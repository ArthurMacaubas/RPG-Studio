import { expect, it } from 'vitest';
import { swapOrder } from './order';

it('troca dois itens e grava só o que mudou', () => {
  expect(swapOrder([{ id: 'a', order: 0 }, { id: 'b', order: 4 }, { id: 'c', order: 9 }], 0, 1)).toEqual([{ id: 'b', order: 0 }, { id: 'a', order: 4 }]);
});

it('separa itens que estavam empatados', () => {
  expect(swapOrder([{ id: 'a', order: 1 }, { id: 'b', order: 1 }], 1, 0)).toEqual([{ id: 'a', order: 2 }]);
});

it('não faz nada além das pontas', () => {
  expect(swapOrder([{ id: 'a', order: 0 }], 0, 1)).toEqual([]);
});
