import { describe, expect, it } from 'vitest';
import { countDone, pickInitialSession, toggleItem } from './sessionRoom';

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
