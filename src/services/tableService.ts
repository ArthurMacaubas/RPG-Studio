import { assertCampaignRole, getCampaignAccess } from '@/lib/access';
import { DomainError } from '@/lib/apiErrors';
import { prisma } from '@/lib/prisma';
import { damageVitals, hitPointPatch, hitPointsOf, restSheet, type RestKind } from '@/lib/sheetRules';
import { recordAudit } from '@/services/auditService';
import { combatService } from '@/services/combatService';
import { playerVisibleWhere } from '@/services/playerModeService';
import { rollService } from '@/services/rollService';
import { changeSheet, sheetData } from '@/services/sheetService';
import type { TablePulse } from '@/types';

/** O que muda enquanto a mesa joga: dados, turno, vida e o que o Mestre acabou de revelar. */
export const tableService = {
  async pulse(campaignId: string): Promise<TablePulse> {
    const { campaign, role, user } = await getCampaignAccess(campaignId);
    if (role === 'OWNER') {
      const [rolls, combat, sheets] = await Promise.all([
        rollService.list(campaignId, campaign.ownerId, user.id),
        prisma.combatEncounter.findFirst({ where: { campaignId, status: { not: 'ENDED' } }, orderBy: [{ status: 'desc' }, { updatedAt: 'desc' }], select: { status: true, participants: { select: { updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: 1 } } }),
        prisma.campaignFile.aggregate({ where: { campaignId, type: 'CHARACTER', isTrashed: false }, _max: { updatedAt: true }, _count: true })
      ]);
      const encounters = await prisma.combatEncounter.aggregate({ where: { campaignId }, _max: { updatedAt: true }, _count: true });
      return {
        rolls,
        inCombat: combat?.status === 'IN_PROGRESS',
        combatStamp: [encounters._count, encounters._max.updatedAt?.getTime(), combat?.participants[0]?.updatedAt.getTime()].join('-'),
        sheetStamp: [sheets._count, sheets._max.updatedAt?.getTime()].join('-')
      };
    }
    const [rolls, encounter, waiting, sheet, config] = await Promise.all([
      rollService.list(campaignId, campaign.ownerId, user.id),
      combatService.getPlayerView(campaignId),
      combatService.waitingInitiative(campaignId, user.id),
      prisma.campaignFile.findFirst({ where: { campaignId, type: 'CHARACTER', authorId: user.id, isTrashed: false }, orderBy: { createdAt: 'asc' }, select: { data: true } }),
      prisma.playerModeConfig.findUnique({ where: { campaignId }, select: { isEnabled: true } })
    ]);
    const visible = config?.isEnabled ? await prisma.campaignFile.aggregate({ where: { AND: [playerVisibleWhere(campaignId, user.id), { OR: [{ authorId: null }, { authorId: { not: user.id } }] }] }, _count: true, _max: { updatedAt: true } }) : null;
    const data = sheetData(sheet?.data);
    return {
      rolls,
      inCombat: encounter !== null,
      encounter,
      waitingInitiative: waiting,
      sheet: sheet ? { vitals: data.vitals ?? null, abilities: data.abilities ?? null, slots: data.slots ?? null, deathSaves: data.deathSaves ?? null } : null,
      discoveries: visible ? [visible._count, visible._max.updatedAt?.getTime()].join('-') : null
    };
  },

  /** Os personagens da campanha, para o Mestre ver o estado do grupo de uma vez. */
  async party(campaignId: string) {
    await assertCampaignRole(campaignId, 'OWNER');
    return prisma.campaignFile.findMany({ where: { campaignId, type: 'CHARACTER', isTrashed: false, isArchived: false }, orderBy: [{ name: 'asc' }], select: { id: true, name: true, data: true } });
  },

  /** Dano ou cura fora do combate: armadilha, queda, poção. */
  async changeHitPoints(campaignId: string, fileId: string, delta: number) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const file = await prisma.campaignFile.findFirst({ where: { id: fileId, campaignId, type: 'CHARACTER', isTrashed: false }, select: { name: true } });
    if (!file) throw new DomainError('Personagem não encontrado nesta campanha.', 404);
    await changeSheet(fileId, (data) => {
      const life = hitPointsOf(data);
      if (life.current === null) throw new DomainError('Preencha a vida máxima na ficha primeiro.', 422);
      return hitPointPatch(data, damageVitals(life, delta));
    });
    void recordAudit({ campaignId, actorId: access.user.id, action: 'COMBAT_HP_CHANGED', entityType: 'CampaignFile', entityId: fileId, metadata: { name: file.name, hitPointDelta: delta } }).catch(() => undefined);
  },

  async rest(campaignId: string, kind: RestKind) {
    const access = await assertCampaignRole(campaignId, 'OWNER');
    const [campaign, party] = await Promise.all([prisma.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { system: true } }), this.party(campaignId)]);
    for (const { id } of party) await changeSheet(id, (data) => restSheet(campaign.system, data, kind));
    void recordAudit({ campaignId, actorId: access.user.id, action: kind === 'long' ? 'PARTY_LONG_REST' : 'PARTY_SHORT_REST', entityType: 'Campaign', entityId: campaignId }).catch(() => undefined);
    return party.length;
  }
};
