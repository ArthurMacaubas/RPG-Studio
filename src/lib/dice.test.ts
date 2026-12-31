import { describe, expect, it } from 'vitest';
import { criticalExpression, parseDice, rollDice, splitDice, withMode } from './dice';

const sequence = (...values: number[]) => () => values.shift()!;

describe('parseDice', () => {
  it('entende dados, soma, subtração e escolha do maior ou menor', () => {
    expect(parseDice('2d6 + 1d4 - 1')).toEqual([{ sign: 1, count: 2, sides: 6 }, { sign: 1, count: 1, sides: 4 }, { sign: -1, value: 1 }]);
    expect(parseDice('4D6kh3')).toEqual([{ sign: 1, count: 4, sides: 6, keep: { best: true, count: 3 } }]);
    expect(parseDice('d%')).toEqual([{ sign: 1, count: 1, sides: 100 }]);
  });
  it.each(['', 'abc', '2d', '0d6', 'd1', '101d6', '1d1001', '2d6kh3', '1d6+', '1+2'])('recusa %j', (text) => expect(parseDice(text)).toBeNull());
});

describe('rollDice', () => {
  it('soma só os dados mantidos e guarda o valor natural do d20', () => {
    expect(rollDice('3d20kh1+5', sequence(4, 20, 9))).toMatchObject({ total: 25, natural: 20, dice: [{ value: 4, kept: false }, { value: 20, kept: true }, { value: 9, kept: false }] });
    expect(rollDice('2d20kl1', sequence(4, 20))).toMatchObject({ total: 4, natural: 4 });
    expect(rollDice('2d6-1', sequence(3, 4))).toMatchObject({ total: 6, natural: null });
  });
});

describe('withMode', () => {
  it('vantagem e desvantagem em um d20', () => {
    expect(withMode('1d20+3', 'advantage')).toBe('2d20kh1+3');
    expect(withMode('1d20+3', 'disadvantage')).toBe('2d20kl1+3');
    expect(withMode('2d6', 'advantage')).toBe('2d6');
  });
  it('no Ordem Paranormal, soma ou tira um dado', () => {
    expect(withMode('3d20kh1+5', 'advantage')).toBe('4d20kh1+5');
    expect(withMode('3d20kh1+5', 'disadvantage')).toBe('2d20kh1+5');
    expect(withMode('2d20kl1', 'advantage')).toBe('1d20');
    expect(withMode('2d20kl1', 'disadvantage')).toBe('3d20kl1');
  });
});

it('crítico dobra os dados, não o bônus', () => expect(criticalExpression('2d6+1d4+3')).toBe('4d6+2d4+3'));

it('acha as rolagens dentro de uma descrição', () => {
  expect(splitDice('+7 para acertar, 2d8+4 de impacto e 1d6.')).toEqual([{ text: '+7', roll: '1d20+7' }, { text: ' para acertar, ' }, { text: '2d8+4', roll: '2d8+4' }, { text: ' de impacto e ' }, { text: '1d6', roll: '1d6' }, { text: '.' }]);
  expect(splitDice('recebe +2 na Defesa')).toEqual([{ text: 'recebe +2 na Defesa' }]);
});
