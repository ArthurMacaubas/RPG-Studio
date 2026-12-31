import { describe, expect, it } from 'vitest';
import { applyHitPointDelta, canRevealOwnCombatStatus, firstCombatTurn, nextCombatTurn, orderInitiative, previousCombatTurn, turnAfterReorder, uniqueParticipantNames } from './combatRules';

describe('combatRules', () => {
  it('ordena iniciativa por resultado, bônus e nome', () => {
    const ordered = orderInitiative([
      { id: 'threat', name: 'Aberração', initiative: 14, initiativeBonus: 2 },
      { id: 'ana', name: 'Ana', initiative: 16, initiativeBonus: 1 },
      { id: 'bia', name: 'Bia', initiative: 16, initiativeBonus: 3 }
    ]);

    expect(ordered.map(({ id, turnOrder }) => ({ id, turnOrder }))).toEqual([
      { id: 'bia', turnOrder: 0 },
      { id: 'ana', turnOrder: 1 },
      { id: 'threat', turnOrder: 2 }
    ]);
  });

  it('avança a rodada ao retornar para o primeiro participante ativo', () => {
    const participants = [
      { id: 'a', name: 'A', initiative: 20, initiativeBonus: 0, turnOrder: 0 },
      { id: 'b', name: 'B', initiative: 10, initiativeBonus: 0, turnOrder: 1 },
      { id: 'c', name: 'C', initiative: 5, initiativeBonus: 0, turnOrder: 2, isDefeated: true }
    ];

    expect(nextCombatTurn(participants, 0, 1)).toMatchObject({ turnOrder: 1, round: 1 });
    expect(nextCombatTurn(participants, 1, 1)).toMatchObject({ turnOrder: 0, round: 2 });
  });

  const trio = [
    { id: 'a', name: 'A', initiative: 20, initiativeBonus: 0, turnOrder: 0 },
    { id: 'b', name: 'B', initiative: 10, initiativeBonus: 0, turnOrder: 1, isDefeated: true },
    { id: 'c', name: 'C', initiative: 5, initiativeBonus: 0, turnOrder: 2 }
  ];

  it('segue a ordem quando quem está na vez foi derrotado', () => {
    expect(nextCombatTurn(trio, 1, 3)).toMatchObject({ turnOrder: 2, round: 3 });
    const lastFell = trio.map((item) => ({ ...item, isDefeated: item.id === 'c' }));
    expect(nextCombatTurn(lastFell, 2, 3)).toMatchObject({ turnOrder: 0, round: 4 });
  });

  it('volta um turno, sem passar do começo do combate', () => {
    expect(previousCombatTurn(trio, 2, 1)).toEqual({ turnOrder: 0, round: 1 });
    expect(previousCombatTurn(trio, 0, 2)).toEqual({ turnOrder: 2, round: 1 });
    expect(previousCombatTurn(trio, 0, 1)).toBeNull();
  });

  it('começa por quem está de pé', () => {
    expect(firstCombatTurn(trio.map((item) => ({ ...item, isDefeated: item.id !== 'c' })))).toBe(2);
    expect(firstCombatTurn(trio.map((item) => ({ ...item, isDefeated: true })))).toBeNull();
  });

  it('mantém a vez da mesma pessoa quando a ordem muda', () => {
    const joined = orderInitiative([...trio, { id: 'd', name: 'D', initiative: 30, initiativeBonus: 0 }]);
    expect(turnAfterReorder(trio, joined, 2)).toBe(3);
  });

  it('passa a vez ao seguinte quando quem jogava sai do combate', () => {
    const active = trio.map((item) => ({ ...item, isDefeated: false }));
    const withoutB = orderInitiative(active.filter((item) => item.id !== 'b'));
    expect(turnAfterReorder(active, withoutB, 1)).toBe(1);
    const withoutC = orderInitiative(active.filter((item) => item.id !== 'c'));
    expect(turnAfterReorder(active, withoutC, 2)).toBe(0);
  });

  it('numera participantes com o mesmo nome', () => {
    expect(uniqueParticipantNames(['Zumbi', 'Ana', 'Zumbi', 'Zumbi'])).toEqual(['Zumbi', 'Ana', 'Zumbi 2', 'Zumbi 3']);
    expect(uniqueParticipantNames(['Zumbi'], ['Zumbi', 'Zumbi 2'])).toEqual(['Zumbi 3']);
  });

  it('aplica dano e cura respeitando os limites de HP', () => {
    expect(applyHitPointDelta(8, 10, -12)).toEqual({ currentHp: 0, isDefeated: true });
    expect(applyHitPointDelta(8, 10, 9)).toEqual({ currentHp: 10, isDefeated: false });
  });

  it('expõe HP somente para a ficha visível e pertencente ao jogador atual', () => {
    const visibleSourceFileIds = new Set(['character-1']);
    expect(canRevealOwnCombatStatus({ kind: 'CHARACTER', sourceFileId: 'character-1', sourceAuthorId: 'player-1', userId: 'player-1', visibleSourceFileIds })).toBe(true);
    expect(canRevealOwnCombatStatus({ kind: 'CHARACTER', sourceFileId: 'character-1', sourceAuthorId: 'gm-1', userId: 'player-1', visibleSourceFileIds })).toBe(false);
    expect(canRevealOwnCombatStatus({ kind: 'THREAT', sourceFileId: 'character-1', sourceAuthorId: 'player-1', userId: 'player-1', visibleSourceFileIds })).toBe(false);
    expect(canRevealOwnCombatStatus({ kind: 'CHARACTER', sourceFileId: 'character-2', sourceAuthorId: 'player-1', userId: 'player-1', visibleSourceFileIds })).toBe(false);
  });
});
