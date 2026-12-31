import { describe, expect, it } from 'vitest';
import { leftovers, countDone, pickInitialSession, toggleItem, sceneClock, spentSeconds, toggleScene } from './sessionRoom';

const plan = (id: string, order: number, status: 'PLANNED' | 'COMPLETED') => ({ id, order, status });

describe('sala de sessão', () => {
  it('abre o planejamento pedido', () => {
    expect(pickInitialSession([plan('a', 0, 'PLANNED'), plan('b', 1, 'COMPLETED')], [], 'b')).toEqual({ kind: 'plan', id: 'b' });
  });
  it('sem pedido válido, abre o primeiro planejamento não concluído', () => {
    const plans = [plan('c', 2, 'PLANNED'), plan('b', 1, 'PLANNED'), plan('a', 0, 'COMPLETED')];
    expect(pickInitialSession(plans, [{ id: 'f' }], 'inexistente')).toEqual({ kind: 'plan', id: 'b' });
  });
  it('com tudo concluído, abre o último planejamento', () => {
    expect(pickInitialSession([plan('b', 1, 'COMPLETED'), plan('a', 0, 'COMPLETED')], [])).toEqual({ kind: 'plan', id: 'b' });
  });
  it('sem planejamentos, usa o primeiro arquivo; sem nada, null', () => {
    expect(pickInitialSession([], [{ id: 'f' }, { id: 'g' }])).toEqual({ kind: 'file', id: 'f' });
    expect(pickInitialSession([], [])).toBeNull();
  });
  it('marca só o item indicado, sem alterar a lista original', () => {
    const items = [{ id: '1', label: 'x', done: false }, { id: '2', label: 'x', done: false }];
    expect(toggleItem(items, 1)).toEqual([items[0], { id: '2', label: 'x', done: true }]);
    expect(items[1]?.done).toBe(false);
    expect(countDone(toggleItem(items, 1))).toBe(1);
  });
});

describe('tempo das cenas', () => {
  const agenda = [{ done: true, minutes: 20, seconds: 24 * 60 }, { done: false, minutes: 15 }, { done: false, minutes: 30 }];

  it('dá à cena em andamento o tempo que sobra e mede o atraso acumulado', () => {
    expect(sceneClock(agenda, 40 * 60)).toEqual({ current: 1, seconds: 16 * 60, lateMinutes: 5 });
    expect(sceneClock(agenda, 30 * 60).lateMinutes).toBe(-5);
    expect(sceneClock([{ done: false }], 60)).toEqual({ current: 0, seconds: 60, lateMinutes: null });
    expect(sceneClock([], 60)).toEqual({ current: -1, seconds: 0, lateMinutes: null });
  });

  it('guarda a duração só da cena em andamento e apaga ao reabrir', () => {
    const next = toggleScene(agenda, 1, 40 * 60);
    expect(next[1]).toEqual({ done: true, minutes: 15, seconds: 16 * 60 });
    expect(toggleScene(next, 1, 50 * 60)[1]).toEqual({ done: false, minutes: 15 });
    expect(toggleScene(agenda, 2, 40 * 60)[2]).toEqual({ done: true, minutes: 30 });
    // Relógio zerado no meio da sessão não vira tempo negativo.
    expect(toggleScene(agenda, 1, 0)[1]).toEqual({ done: true, minutes: 15 });
  });
});

describe('spentSeconds', () => {
  it('soma só as cenas concluídas, para o relógio continuar em outro aparelho', () => {
    const agenda = [{ done: true, seconds: 1440 }, { done: true }, { done: false, seconds: 99 }];
    expect(spentSeconds(agenda)).toBe(1440);
    expect(sceneClock(agenda, spentSeconds(agenda) + 5).seconds).toBe(5);
  });
});

describe('leftovers', () => {
  const item = (id: string, done: boolean, extra = {}) => ({ id, label: id, done, ...extra });
  const played = { name: 'Sessão 1', order: 1, status: 'COMPLETED' as const, agenda: [item('a', true), item('b', false, { minutes: 20, seconds: 90 })], objectives: [item('c', false)] };
  it('leva o que ficou por fazer, sem o tempo gasto', () => {
    expect(leftovers([played])).toEqual({ from: 'Sessão 1', count: 2, agenda: [{ id: 'b', label: 'b', done: false, minutes: 20 }], objectives: [{ id: 'c', label: 'c', done: false }] });
  });
  it('não repete quando já existe uma sessão depois, nem sem pendências', () => {
    expect(leftovers([played, { ...played, order: 2, status: 'PLANNED' }])).toBeNull();
    expect(leftovers([{ ...played, agenda: [], objectives: [] }])).toBeNull();
    expect(leftovers([])).toBeNull();
  });
});
