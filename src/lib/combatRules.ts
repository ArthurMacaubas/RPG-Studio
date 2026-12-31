export type InitiativeParticipant = {
  id?: string;
  name: string;
  initiative: number;
  initiativeBonus: number;
  isDefeated?: boolean;
};

export function orderInitiative<T extends InitiativeParticipant>(participants: T[]): Array<T & { turnOrder: number }> {
  return [...participants]
    .sort((left, right) => {
      const initiative = right.initiative - left.initiative;
      if (initiative !== 0) return initiative;
      const bonus = right.initiativeBonus - left.initiativeBonus;
      if (bonus !== 0) return bonus;
      return left.name.localeCompare(right.name, 'pt-BR');
    })
    .map((participant, turnOrder) => ({ ...participant, turnOrder }));
}

type TurnParticipant = { turnOrder: number; isDefeated?: boolean };

function activeTurns(participants: TurnParticipant[]) {
  return participants.filter((participant) => !participant.isDefeated).map((participant) => participant.turnOrder).sort((left, right) => left - right);
}

export function firstCombatTurn(participants: TurnParticipant[]) {
  return activeTurns(participants)[0] ?? null;
}

/** Quem está na vez pode já ter caído: o próximo é o seguinte na ordem, não o primeiro da lista. */
export function nextCombatTurn(participants: TurnParticipant[], currentTurnOrder: number, round: number) {
  const active = activeTurns(participants);
  const first = active[0];
  if (first === undefined) return { turnOrder: 0, round, hasActiveParticipant: false };
  const next = active.find((turnOrder) => turnOrder > currentTurnOrder);
  return next === undefined
    ? { turnOrder: first, round: round + 1, hasActiveParticipant: true }
    : { turnOrder: next, round, hasActiveParticipant: true };
}

/** Desfaz um avanço. Devolve `null` no começo do combate. */
export function previousCombatTurn(participants: TurnParticipant[], currentTurnOrder: number, round: number) {
  const active = activeTurns(participants);
  const previous = active.filter((turnOrder) => turnOrder < currentTurnOrder).at(-1);
  if (previous !== undefined) return { turnOrder: previous, round };
  const last = active.at(-1);
  return round > 1 && last !== undefined ? { turnOrder: last, round: round - 1 } : null;
}

/** Depois de alguém entrar, sair ou mudar de iniciativa, a vez continua com a mesma pessoa. */
export function turnAfterReorder(before: Array<{ id?: string; turnOrder: number }>, after: Array<{ id?: string; turnOrder: number }>, currentTurnOrder: number) {
  const queue = [...before].sort((left, right) => left.turnOrder - right.turnOrder);
  const start = Math.max(0, queue.findIndex((participant) => participant.turnOrder === currentTurnOrder));
  for (const participant of [...queue.slice(start), ...queue.slice(0, start)]) {
    const match = after.find((item) => item.id === participant.id);
    if (match) return match.turnOrder;
  }
  return 0;
}

/** Três fichas iguais viram "Zumbi", "Zumbi 2" e "Zumbi 3", para saber em quem o dano caiu. */
export function uniqueParticipantNames(names: string[], taken: string[] = []) {
  const used = new Set(taken);
  return names.map((name) => {
    let candidate = name;
    for (let number = 2; used.has(candidate); number += 1) candidate = `${name} ${number}`;
    used.add(candidate);
    return candidate;
  });
}

export function applyHitPointDelta(currentHp: number | null, maxHp: number | null, delta: number) {
  if (currentHp === null) return { currentHp: null, isDefeated: false };
  const ceiling = maxHp ?? Number.POSITIVE_INFINITY;
  const nextHp = Math.max(0, Math.min(ceiling, currentHp + delta));
  return { currentHp: nextHp, isDefeated: nextHp <= 0 };
}

export function canRevealOwnCombatStatus(input: { kind: 'CHARACTER' | 'THREAT'; sourceFileId: string | null; sourceAuthorId: string | null | undefined; userId: string; visibleSourceFileIds: Set<string> }) {
  return input.kind === 'CHARACTER'
    && input.sourceFileId !== null
    && input.sourceAuthorId === input.userId
    && input.visibleSourceFileIds.has(input.sourceFileId);
}
