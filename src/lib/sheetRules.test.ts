import { describe, expect, it } from 'vitest';
import { attackRoll, attributeRoll, damageVitals, hitPointsOf, initiativeRoll, proficiencyOf, restSheet, saveRoll, skillBonus, skillRoll, tickConditions, untickConditions, useAbility } from './sheetRules';

describe('testes por sistema', () => {
  it('D&D: modificador do atributo, proficiência pelo nível e especialização em dobro', () => {
    const data = { level: 5, attributes: { dex: 16 }, skills: { stealth: true }, training: { sleight_of_hand: 2 }, saves: { dex: true } };
    expect(proficiencyOf(data)).toBe(3);
    expect(attributeRoll('DND_5E', data, 'dex')).toBe('1d20+3');
    expect(skillRoll('DND_5E', data, { id: 'stealth', name: '', linkedAttr: 'dex' })).toBe('1d20+6');
    expect(skillBonus('DND_5E', data, { id: 'sleight_of_hand', name: '', linkedAttr: 'dex' })).toBe(9);
    expect(saveRoll(data, 'dex')).toBe('1d20+6');
    expect(saveRoll(data, 'str')).toBe('1d20');
    expect(initiativeRoll('DND_5E', data)).toBe('1d20+3');
  });
  it('Ordem Paranormal: um d20 por ponto de atributo, fica o maior; com zero, dois e o menor', () => {
    const data = { attributes: { agilidade: 3, forca: 0 }, training: { furtividade: 10, iniciativa: 5 }, skills: { luta: true } };
    expect(skillRoll('ORDEM_PARANORMAL', data, { id: 'furtividade', name: '', linkedAttr: 'agilidade' })).toBe('3d20kh1+10');
    expect(attributeRoll('ORDEM_PARANORMAL', data, 'forca')).toBe('2d20kl1');
    expect(attributeRoll('ORDEM_PARANORMAL', {}, 'vigor')).toBe('1d20');
    expect(initiativeRoll('ORDEM_PARANORMAL', data)).toBe('3d20kh1+5');
    expect(attackRoll('ORDEM_PARANORMAL', data, { id: 'a', name: 'Faca', test: 'luta', bonus: 2 })).toBe('2d20kl1+7');
  });
  it('sistema próprio: soma o valor, ou rola d100 quando o atributo é uma porcentagem', () => {
    const attributes = [{ id: 'f', name: '', shortLabel: '', min: 0, max: 10, defaultVal: 2 }, { id: 's', name: '', shortLabel: '', min: 0, max: 100, defaultVal: 50 }];
    expect(attributeRoll('CUSTOM', {}, 'f', attributes)).toBe('1d20+2');
    expect(attributeRoll('CUSTOM', {}, 's', attributes)).toBe('1d100');
  });
});

describe('vida', () => {
  it('lê fichas antigas, que guardavam a vida nos atributos', () => {
    expect(hitPointsOf({ attributes: { hp: 12 } })).toEqual({ current: 12, max: 12, temp: 0 });
    expect(hitPointsOf({ vitals: { current: 3, max: 9, temp: 2 } })).toEqual({ current: 3, max: 9, temp: 2 });
    expect(hitPointsOf({})).toEqual({ current: null, max: null, temp: 0 });
  });
  it('o dano gasta primeiro a vida temporária; a cura não passa do máximo', () => {
    expect(damageVitals({ current: 10, max: 12, temp: 4 }, -6)).toEqual({ current: 8, max: 12, temp: 0 });
    expect(damageVitals({ current: 10, max: 12, temp: 4 }, -3)).toEqual({ current: 10, max: 12, temp: 1 });
    expect(damageVitals({ current: 10, max: 12, temp: 4 }, 9)).toEqual({ current: 12, max: 12, temp: 4 });
    expect(damageVitals({ current: null, max: null, temp: 0 }, -3)).toEqual({ current: null, max: null, temp: 0 });
  });
});

describe('descanso e usos', () => {
  const abilities = [{ id: 'a', name: 'Fúria', uses: 0, usesMax: 3 }, { id: 'b', name: 'Surto', uses: 0, usesMax: 1, recharge: 'short' as const }];
  it('longo devolve tudo; curto só o que volta no curto', () => {
    const data = { vitals: { current: 1, max: 20, temp: 3 }, abilities, slots: { 1: { used: 2, max: 4 } }, deathSaves: { success: 1, failure: 2 } };
    expect(restSheet('DND_5E', data, 'long')).toEqual({ vitals: { current: 20, max: 20, temp: 0 }, abilities: [{ ...abilities[0], uses: 3 }, { ...abilities[1], uses: 1 }], slots: { 1: { used: 0, max: 4 } }, deathSaves: { success: 0, failure: 0 } });
    expect(restSheet('DND_5E', data, 'short')).toEqual({ abilities: [abilities[0], { ...abilities[1], uses: 1 }] });
  });
  it('no Ordem Paranormal, dormir devolve vida e esforço até o limite do NEX', () => {
    expect(restSheet('ORDEM_PARANORMAL', { level: 20, vitals: { current: 5, max: 30, secondaryCurrent: 2, peMax: 4 } }, 'long').vitals).toMatchObject({ current: 9, secondaryCurrent: 4 });
  });
  it('gastar um uso guarda o total em fichas antigas', () => {
    expect(useAbility({ id: 'x', name: 'Sopro', uses: 2 }, -1)).toEqual({ id: 'x', name: 'Sopro', uses: 1, usesMax: 2 });
    expect(useAbility({ id: 'x', name: 'Sopro', uses: 0, usesMax: 2 }, -1).uses).toBe(0);
  });
});

it('condições com duração contam no fim do turno e somem no zero', () => {
  expect(tickConditions(['Caído', 'Atordoado (2)', 'Cego (1)'])).toEqual(['Caído', 'Atordoado (1)']);
  expect(untickConditions(['Caído', 'Atordoado (1)'])).toEqual(['Caído', 'Atordoado (2)']);
});
