import { CombatEncounterStatus, CombatParticipantKind, FileType, Prisma } from '@prisma/client';
import { assertCampaignRole, getCampaignAccess } from '@/lib/access';
import { canRevealOwnCombatStatus, firstCombatTurn, nextCombatTurn, orderInitiative, previousCombatTurn, turnAfterReorder, uniqueParticipantNames } from '@/lib/combatRules';
import { prisma } from '@/lib/prisma';
import { playerVisibleWhere } from '@/services/playerModeService';
import { recordAudit } from '@/services/auditService';
import { logHistory } from '@/services/historyService';
import { DomainError } from '@/lib/apiErrors';
import { damageVitals, hitPointPatch, hitPointsOf, initiativeBonus, initiativeRoll, tickConditions, untickConditions, type HitPoints } from '@/lib/sheetRules';
import { lockSheet, sheetData } from '@/services/sheetService';
import { rollService } from '@/services/rollService';
import { plus, rollDice } from '@/lib/dice';
import { randomInt } from 'crypto';
import type { HitPointSnapshot } from '@/types';

type CombatParticipantInput = {
  sourceFileId?: string;
  name: string;
  kind: CombatParticipantKind;
  initiative: number;
  initiativeBonus?: number;
  currentHp?: number | null;
  maxHp?: number | null;
  conditions?: string[];
  isVisibleToPlayers?: boolean;
};

type HitPointChange = { participantId: string; hitPointDelta: number };
type ParticipantPatch = { initiative?: number; isDefeated?: boolean; conditions?: string[]; isVisibleToPlayers?: boolean };

type EncounterInput = {
  name: string;
  sessionId?: string;
  participants: CombatParticipantInput[];
};

const encounterInclude = {
  session: { select: { id: true, name: true } },
  participants: {
    orderBy: { turnOrder: 'asc' },
    include: { sourceFile: { select: { id: true, name: true, type: true, authorId: true } } }
  }
} satisfies Prisma.CombatEncounterInclude;

/** NPCs lutam ao lado dos personagens; a ameaça é uma ficha própria. */
const KIND_BY_TYPE: Partial<Record<FileType, CombatParticipantKind>> = { CHARACTER: 'CHARACTER', NPC: 'CHARACTER', THREAT: 'THREAT' };

const MAX_PARTICIPANTS = 40;

function normalizedConditions(value: string[] | undefined) {
  return [...new Set((value ?? []).map((item) => item.trim()).filter(Boolean))].slice(0, 12);
}

type Tx = Prisma.TransactionClient;
type Encounter = Prisma.CombatEncounterGetPayload<{ include: typeof encounterInclude }>;

async function findEncounter(campaignId: string, encounterId: string, db: Tx = prisma) {
  const encounter = await db.combatEncounter.findFirst({ where: { id: encounterId, campaignId }, include: encounterInclude });
  if (!encounter) throw new DomainError('Encontro não encontrado nesta campanha.', 404);
  return encounter;
}

/** Trava o encontro durante a mudança: dois cliques seguidos valem como duas ações, não uma. */
function changeEncounter(campaignId: string, encounterId: string, work: (tx: Tx, encounter: Encounter) => Promise<unknown>) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "CombatEncounter" WHERE "id" = ${encounterId} FOR UPDATE`;
    await work(tx, await findEncounter(campaignId, encounterId, tx));
    return findEncounter(campaignId, encounterId, tx);
  });
}

async function saveOrder(tx: Tx, encounter: Encounter, participants: Array<{ id: string; name: string; initiative: number; initiativeBonus: number; turnOrder: number }>, current: { turnOrder: number; round: number }) {
  const ordered = orderInitiative(participants);
  for (const participant of ordered) {
    if (participant.turnOrder === participants.find((item) => item.id === participant.id)?.turnOrder) continue;
    await tx.combatParticipant.update({ where: { id: participant.id }, data: { turnOrder: participant.turnOrder } });
  }
  await tx.combatEncounter.update({
    where: { id: encounter.id },
    data: { turnIndex: turnAfterReorder(encounter.participants, ordered, current.turnOrder), round: current.round }
  });
}

function assertOpen(encounter: Encounter) {
  if (encounter.status === 'ENDED') throw new DomainError('Este combate já foi encerrado.', 409);
}

/** Confere as fichas de origem e completa nome, pontos de vida e condições. */
async function prepareParticipants(campaignId: string, input: CombatParticipantInput[], takenNames: string[] = [], db: Tx = prisma) {
  const sourceIds = [...new Set(input.flatMap((participant) => participant.sourceFileId ? [participant.sourceFileId] : []))];
  const sourceFiles = sourceIds.length
    ? await db.campaignFile.findMany({ where: { id: { in: sourceIds }, campaignId, isTrashed: false }, select: { id: true, type: true, name: true } })
    : [];
  const sourceById = new Map(sourceFiles.map((file) => [file.id, file]));

  const participants = input.map((participant) => {
    const source = participant.sourceFileId ? sourceById.get(participant.sourceFileId) : undefined;
    if (participant.sourceFileId && !source) throw new DomainError('Um participante não pertence à campanha ou está na lixeira.');
    if (source && KIND_BY_TYPE[source.type] !== participant.kind) throw new DomainError('O tipo do participante não corresponde ao arquivo selecionado.');
    const name = participant.name.trim() || source?.name;
    if (!name) throw new DomainError('Todo participante precisa de um nome.');
    const maxHp = participant.maxHp ?? null;
    const currentHp = participant.currentHp ?? maxHp;
    return {
      sourceFileId: participant.sourceFileId || null,
      name,
      kind: participant.kind,
      initiative: Math.trunc(participant.initiative),
      initiativeBonus: Math.trunc(participant.initiativeBonus ?? 0),
      currentHp,
      maxHp,
      conditions: normalizedConditions(participant.conditions),
      // Personagem a zero ainda joga a vez: é quando ele luta contra a morte.
      isDefeated: currentHp === 0 && source?.type !== 'CHARACTER',
      isVisibleToPlayers: participant.isVisibleToPlayers ?? true
    };
  });
  const names = uniqueParticipantNames(participants.map((participant) => participant.name), takenNames);
  return participants.map((participant, index) => ({ ...participant, name: names[index] ?? participant.name }));
}

async function saveHitPoints(tx: Tx, participant: Encounter['participants'][number], life: HitPoints, isDefeated: boolean) {
  await tx.combatParticipant.update({ where: { id: participant.id }, data: { currentHp: life.current, isDefeated } });
  if (participant.sourceFile?.type !== 'CHARACTER') return;
  const sheet = await lockSheet(tx, participant.sourceFile.id);
  if (sheet) await tx.campaignFile.update({ where: { id: participant.sourceFile.id }, data: { data: { ...sheet.data, ...hitPointPatch(sheet.data, life) } as unknown as Prisma.InputJsonValue } });
}

async function changeConditions(tx: Tx, participant: Encounter['participants'][number] | undefined, change: (conditions: string[]) => string[]) {
  const before = (participant?.conditions ?? []) as string[];
  const after = change(before);
  if (participant && after.join() !== before.join()) await tx.combatParticipant.update({ where: { id: participant.id }, data: { conditions: after } });
}

function auditTurn(campaignId: string, actorId: string, encounter: Encounter) {
  void recordAudit({ campaignId, actorId, action: 'COMBAT_TURN_ADVANCED', entityType: 'CombatEncounter', entityId: encounter.id, metadata: { round: encounter.round, turnOrder: encounter.turnIndex, name: encounter.participants.find((participant) => participant.turnOrder === encounter.turnIndex)?.name ?? null } }).catch(() => undefined);
}

function findWaiting(campaignId: string, userId: string) {
  return prisma.combatParticipant.findFirst({
    where: { initiative: 0, encounter: { campaignId, status: { not: 'ENDED' } }, sourceFile: { type: 'CHARACTER', authorId: userId, isTrashed: false } },
    orderBy: { encounter: { status: 'desc' } },
    include: { encounter: { select: { name: true } }, sourceFile: { select: { data: true } } }
  });
}

export const combatService = {
  async listForCampaign(campaignId: string) {
    await assertCampaignRole(campaignId, 'OWNER');
    return prisma.combatEncounter.findMany({
      where: { campaignId },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      include: encounterInclude
    });
  },

  async get(campaignId: string, encounterId: string) {
    await assertCampaignRole(campaignId, 'OWNER');
    return findEncounter(campaignId, encounterId);
  },

  async create(campaignId: string, input: EncounterInput) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const name = input.name.trim();
    if (!name) throw new DomainError('Informe o nome do encontro.', 422);
    if (input.participants.length === 0) throw new DomainError('Adicione ao menos um participante.', 422);

    if (input.sessionId) {
      const session = await prisma.session.findFirst({ where: { id: input.sessionId, campaignId }, select: { id: true } });
      if (!session) throw new DomainError('A sessão informada não pertence a esta campanha.', 422);
    }

    const participants = orderInitiative(await prepareParticipants(campaignId, input.participants));

    const encounter = await prisma.combatEncounter.create({
      data: {
        campaignId,
        sessionId: input.sessionId || null,
        name,
        participants: { create: participants }
      },
      include: encounterInclude
    });
    void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_ENCOUNTER_CREATED', entityType: 'CombatEncounter', entityId: encounter.id, metadata: { name: encounter.name, participants: encounter.participants.length, sessionId: encounter.sessionId } }).catch(() => undefined);
    return encounter;
  },

  async start(campaignId: string, encounterId: string) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const updated = await changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      assertOpen(encounter);
      if (encounter.status === 'IN_PROGRESS') return;
      // Jogadores acompanham um combate por vez.
      await tx.$queryRaw`SELECT "id" FROM "Campaign" WHERE "id" = ${campaignId} FOR NO KEY UPDATE`;
      const running = await tx.combatEncounter.findFirst({ where: { campaignId, status: 'IN_PROGRESS' }, select: { name: true } });
      if (running) throw new DomainError(`Encerre o combate “${running.name}” antes de começar outro.`, 409);
      // O combate pode ter sido preparado dias antes: a vida é a da ficha de hoje.
      for (const participant of encounter.participants) {
        if (participant.sourceFile?.type !== 'CHARACTER') continue;
        const { current, max } = hitPointsOf(sheetData((await lockSheet(tx, participant.sourceFile.id))?.data));
        if (current !== null) await tx.combatParticipant.update({ where: { id: participant.id }, data: { currentHp: current, maxHp: max } });
      }
      const turnIndex = firstCombatTurn(encounter.participants);
      if (turnIndex === null) throw new DomainError('Nenhum participante está de pé para começar o combate.');
      await tx.combatEncounter.update({ where: { id: encounterId }, data: { status: CombatEncounterStatus.IN_PROGRESS, round: 1, turnIndex, startedAt: new Date(), endedAt: null } });
    });
    void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_STARTED', entityType: 'CombatEncounter', entityId: encounterId, metadata: { name: updated.name } }).catch(() => undefined);
    return updated;
  },

  /** Sorteia a iniciativa de quem ainda não tem, com o teste do sistema da campanha. */
  async rollMissing(campaignId: string, encounterId: string) {
    await assertCampaignRole(campaignId, 'OWNER');
    const { system } = await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { system: true } });
    return changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      assertOpen(encounter);
      const files = await tx.campaignFile.findMany({ where: { id: { in: encounter.participants.flatMap((item) => item.sourceFileId ?? []) } }, select: { id: true, data: true } });
      const rolled = encounter.participants.map((participant) => {
        if (participant.initiative !== 0) return participant;
        const file = files.find((item) => item.id === participant.sourceFileId);
        const expression = file ? initiativeRoll(system, sheetData(file.data)) : plus('1d20', participant.initiativeBonus);
        return { ...participant, initiative: rollDice(expression, (sides) => randomInt(1, sides + 1))!.total };
      });
      for (const [index, participant] of rolled.entries()) {
        if (participant.initiative !== encounter.participants[index]!.initiative) await tx.combatParticipant.update({ where: { id: participant.id }, data: { initiative: participant.initiative } });
      }
      await saveOrder(tx, encounter, rolled, { turnOrder: encounter.turnIndex, round: encounter.round });
    });
  },

  /** Combate montado ou em andamento em que o personagem do jogador ainda não tem iniciativa. */
  async waitingInitiative(campaignId: string, userId: string) {
    const participant = await findWaiting(campaignId, userId);
    return participant ? { combat: participant.encounter.name, name: participant.name } : null;
  },

  async rollOwnInitiative(campaignId: string) {
    const access = await getCampaignAccess(campaignId);
    const waiting = await findWaiting(campaignId, access.user.id);
    if (!waiting?.sourceFile) throw new DomainError('Sua iniciativa já foi rolada, ou não há combate esperando por ela.', 409);
    const { system } = await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { system: true } });
    const data = sheetData(waiting.sourceFile.data);
    const result = await rollService.roll(campaignId, { expression: initiativeRoll(system, data), label: `Iniciativa de ${waiting.name}` });
    await changeEncounter(campaignId, waiting.encounterId, async (tx, encounter) => {
      const { count } = await tx.combatParticipant.updateMany({ where: { id: waiting.id, initiative: 0 }, data: { initiative: result.total, initiativeBonus: initiativeBonus(system, data) } });
      if (!count) return;
      const participants = await tx.combatParticipant.findMany({ where: { encounterId: encounter.id } });
      await saveOrder(tx, encounter, participants, { turnOrder: encounter.turnIndex, round: encounter.round });
    });
    return result;
  },

  /** O jogador encerra a própria vez sem esperar o Mestre clicar. */
  async passOwnTurn(campaignId: string) {
    const access = await getCampaignAccess(campaignId);
    const running = await prisma.combatEncounter.findFirst({ where: { campaignId, status: 'IN_PROGRESS' }, select: { id: true } });
    if (!running) throw new DomainError('Não há combate em andamento.', 409);
    const updated = await changeEncounter(campaignId, running.id, async (tx, encounter) => {
      const mine = encounter.participants.find((participant) => participant.turnOrder === encounter.turnIndex);
      if (encounter.status !== 'IN_PROGRESS' || mine?.sourceFile?.type !== 'CHARACTER' || mine.sourceFile.authorId !== access.user.id) throw new DomainError('Ainda não é a sua vez.', 409);
      const next = nextCombatTurn(encounter.participants, encounter.turnIndex, encounter.round);
      await changeConditions(tx, mine, tickConditions);
      await tx.combatEncounter.update({ where: { id: encounter.id }, data: { turnIndex: next.turnOrder, round: next.round } });
    });
    auditTurn(campaignId, access.user.id, updated);
  },

  async advance(campaignId: string, encounterId: string) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const updated = await changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      if (encounter.status !== 'IN_PROGRESS') throw new DomainError('Inicie o combate antes de avançar o turno.', 409);
      const next = nextCombatTurn(encounter.participants, encounter.turnIndex, encounter.round);
      if (!next.hasActiveParticipant) throw new DomainError('Não há participantes de pé para avançar o turno.');
      await changeConditions(tx, encounter.participants.find((participant) => participant.turnOrder === encounter.turnIndex), tickConditions);
      await tx.combatEncounter.update({ where: { id: encounterId }, data: { turnIndex: next.turnOrder, round: next.round } });
    });
    auditTurn(campaignId, access.user.id, updated);
    return updated;
  },

  async goBack(campaignId: string, encounterId: string) {
    await assertCampaignRole(campaignId, 'OWNER');
    return changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      if (encounter.status !== 'IN_PROGRESS') throw new DomainError('Este combate não está em andamento.', 409);
      const previous = previousCombatTurn(encounter.participants, encounter.turnIndex, encounter.round);
      if (!previous) throw new DomainError('O combate já está no primeiro turno.', 409);
      await changeConditions(tx, encounter.participants.find((participant) => participant.turnOrder === previous.turnOrder), untickConditions);
      await tx.combatEncounter.update({ where: { id: encounterId }, data: { turnIndex: previous.turnOrder, round: previous.round } });
    });
  },

  async end(campaignId: string, encounterId: string) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const updated = await changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      assertOpen(encounter);
      await tx.combatEncounter.update({ where: { id: encounterId }, data: { status: CombatEncounterStatus.ENDED, endedAt: new Date() } });
    });
    void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_ENDED', entityType: 'CombatEncounter', entityId: encounterId, metadata: { round: updated.round, name: updated.name } }).catch(() => undefined);
    return updated;
  },

  async remove(campaignId: string, encounterId: string) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const { count } = await prisma.combatEncounter.deleteMany({ where: { id: encounterId, campaignId, status: { not: 'IN_PROGRESS' } } });
    if (count === 0) {
      await findEncounter(campaignId, encounterId);
      throw new DomainError('Encerre o combate antes de apagar.', 409);
    }
    void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_REMOVED', entityType: 'CombatEncounter', entityId: encounterId }).catch(() => undefined);
  },

  async addParticipants(campaignId: string, encounterId: string, input: CombatParticipantInput[]) {
    await assertCampaignRole(campaignId, 'OWNER');
    return changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      assertOpen(encounter);
      if (encounter.participants.length + input.length > MAX_PARTICIPANTS) throw new DomainError(`Um combate pode ter até ${MAX_PARTICIPANTS} participantes.`);
      const prepared = await prepareParticipants(campaignId, input, encounter.participants.map((participant) => participant.name), tx);
      const last = Math.max(-1, ...encounter.participants.map((participant) => participant.turnOrder));
      await tx.combatParticipant.createMany({ data: prepared.map((participant, index) => ({ ...participant, encounterId, turnOrder: last + 1 + index })) });
      const participants = await tx.combatParticipant.findMany({ where: { encounterId } });
      await saveOrder(tx, encounter, participants, { turnOrder: encounter.turnIndex, round: encounter.round });
    });
  },

  async removeParticipant(campaignId: string, encounterId: string, participantId: string) {
    await assertCampaignRole(campaignId, 'OWNER');
    return changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      assertOpen(encounter);
      const leaving = encounter.participants.find((participant) => participant.id === participantId);
      if (!leaving) throw new DomainError('Participante não encontrado neste combate.', 404);
      const remaining = encounter.participants.filter((participant) => participant.id !== participantId);
      if (remaining.length === 0) throw new DomainError('O combate precisa de ao menos um participante.');
      await tx.combatParticipant.delete({ where: { id: participantId } });
      const hadTurn = encounter.status === 'IN_PROGRESS' && leaving.turnOrder === encounter.turnIndex;
      const current = hadTurn ? nextCombatTurn(remaining, encounter.turnIndex, encounter.round) : { turnOrder: encounter.turnIndex, round: encounter.round };
      await saveOrder(tx, encounter, remaining, current);
    });
  },

  /**
   * Dano e cura em um ou vários alvos de uma vez. A vida do personagem muda também na ficha;
   * a de uma ameaça não, porque a mesma ficha serve a vários inimigos.
   */
  async changeHitPoints(campaignId: string, encounterId: string, changes: HitPointChange[]) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const undo: HitPointSnapshot[] = [];
    const encounter = await changeEncounter(campaignId, encounterId, async (tx, current) => {
      assertOpen(current);
      for (const change of changes) {
        const participant = current.participants.find((item) => item.id === change.participantId);
        if (!participant) throw new DomainError('Participante não encontrado neste combate.', 404);
        if (participant.currentHp === null) throw new DomainError(`${participant.name} está sem vida definida.`, 422);
        const sheet = participant.sourceFile?.type === 'CHARACTER' ? await lockSheet(tx, participant.sourceFile.id) : null;
        const before = { current: participant.currentHp, max: participant.maxHp, temp: sheet ? hitPointsOf(sheet.data).temp : 0 };
        const after = damageVitals(before, Math.trunc(change.hitPointDelta));
        undo.push({ participantId: participant.id, currentHp: before.current, temp: before.temp, isDefeated: participant.isDefeated });
        await saveHitPoints(tx, participant, after, after.current! > 0 ? false : sheet ? participant.isDefeated : true);
      }
    });
    for (const { participantId, hitPointDelta } of changes) {
      const participant = encounter.participants.find((item) => item.id === participantId);
      if (participant?.sourceFileId) void logHistory(participant.sourceFileId, 'combat_hp_changed', `HP alterado em ${hitPointDelta > 0 ? '+' : ''}${hitPointDelta}`, access.user.id).catch(() => undefined);
      void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_HP_CHANGED', entityType: 'CombatParticipant', entityId: participantId, metadata: { encounterId, name: participant?.name ?? null, hitPointDelta, isDefeated: participant?.isDefeated ?? false } }).catch(() => undefined);
    }
    return { encounter, undo };
  },

  async restoreHitPoints(campaignId: string, encounterId: string, snapshots: HitPointSnapshot[]) {
    await assertCampaignRole(campaignId, 'OWNER');
    const encounter = await changeEncounter(campaignId, encounterId, async (tx, current) => {
      assertOpen(current);
      for (const { participantId, currentHp, temp, isDefeated } of snapshots) {
        const participant = current.participants.find((item) => item.id === participantId);
        if (participant) await saveHitPoints(tx, participant, { current: Math.min(currentHp, participant.maxHp ?? currentHp), max: participant.maxHp, temp }, isDefeated);
      }
    });
    return { encounter, undo: [] as HitPointSnapshot[] };
  },

  async updateParticipant(campaignId: string, encounterId: string, participantId: string, input: ParticipantPatch) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const updated = await changeEncounter(campaignId, encounterId, async (tx, encounter) => {
      assertOpen(encounter);
      const participant = encounter.participants.find((item) => item.id === participantId);
      if (!participant) throw new DomainError('Participante não encontrado neste combate.', 404);
      await tx.combatParticipant.update({
        where: { id: participantId },
        data: {
          isDefeated: input.isDefeated,
          initiative: input.initiative,
          conditions: input.conditions === undefined ? undefined : normalizedConditions(input.conditions),
          isVisibleToPlayers: input.isVisibleToPlayers
        }
      });
      if (input.initiative !== undefined && input.initiative !== participant.initiative) {
        const participants = encounter.participants.map((item) => item.id === participantId ? { ...item, initiative: input.initiative! } : item);
        await saveOrder(tx, encounter, participants, { turnOrder: encounter.turnIndex, round: encounter.round });
      }
    });
    const participant = updated.participants.find((item) => item.id === participantId);
    void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_PARTICIPANT_UPDATED', entityType: 'CombatParticipant', entityId: participantId, metadata: { encounterId, name: participant?.name ?? null } }).catch(() => undefined);
    return updated;
  },

  async getPlayerView(campaignId: string) {
    const access = await getCampaignAccess(campaignId);
    if (access.role === 'OWNER') return null;
    const config = await prisma.playerModeConfig.findUnique({ where: { campaignId }, select: { isEnabled: true } });
    if (!config?.isEnabled) return null;
    const encounter = await prisma.combatEncounter.findFirst({ where: { campaignId, status: 'IN_PROGRESS' }, orderBy: { updatedAt: 'desc' }, include: encounterInclude });
    if (!encounter) return null;

    const sourceIds = encounter.participants.flatMap((participant) => participant.sourceFileId ? [participant.sourceFileId] : []);
    const visibleFiles = sourceIds.length ? await prisma.campaignFile.findMany({ where: { id: { in: sourceIds }, ...playerVisibleWhere(campaignId, access.user.id) }, select: { id: true } }) : [];
    const visibleSourceIds = new Set(visibleFiles.map((file) => file.id));

    return {
      id: encounter.id,
      name: encounter.name,
      round: encounter.round,
      participants: encounter.participants.filter((participant) => participant.isVisibleToPlayers).map((participant) => {
        const isOwnCharacter = canRevealOwnCombatStatus({ kind: participant.kind, sourceFileId: participant.sourceFileId, sourceAuthorId: participant.sourceFile?.authorId, userId: access.user.id, visibleSourceFileIds: visibleSourceIds });
        return {
          id: participant.id,
          name: participant.name,
          kind: participant.kind,
          initiative: participant.initiative,
          turnOrder: participant.turnOrder,
          isCurrentTurn: participant.turnOrder === encounter.turnIndex,
          isDefeated: participant.isDefeated,
          isOwn: participant.sourceFile?.type === 'CHARACTER' && participant.sourceFile.authorId === access.user.id,
          ownHp: isOwnCharacter ? { currentHp: participant.currentHp, maxHp: participant.maxHp } : null,
          conditions: (isOwnCharacter ? participant.conditions : []) as string[]
        };
      })
    };
  }
};
