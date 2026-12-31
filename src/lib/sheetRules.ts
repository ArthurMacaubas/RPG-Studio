import { plus } from '@/lib/dice';
import { DND5E_ATTRIBUTES, ORDEM_PARANORMAL_ATTRIBUTES, type SheetAttribute, type SheetSkill } from '@/lib/systemPresets';
import type { SheetAbilityItem, SheetAttackItem, SheetData, SystemType } from '@/types';

const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null;

const PRESETS: Partial<Record<SystemType, SheetAttribute[]>> = { DND_5E: DND5E_ATTRIBUTES, ORDEM_PARANORMAL: ORDEM_PARANORMAL_ATTRIBUTES };

function attributeOf(system: SystemType, data: SheetData, id: string, custom?: SheetAttribute[]) {
  const preset = (custom ?? PRESETS[system])?.find((item) => item.id === id);
  return { value: number(data.attributes?.[id]) ?? preset?.defaultVal ?? (system === 'DND_5E' ? 10 : 0), percent: system === 'CUSTOM' && (preset?.max ?? 0) > 30 };
}

export const modifierOf = (score: number) => Math.floor((score - 10) / 2);
export const proficiencyOf = (data: SheetData) => number(data.combat?.proficiency) ?? 2 + Math.floor((Math.max(1, number(data.level) ?? 1) - 1) / 4);

/** Quanto se soma por conhecer a perícia. Fichas antigas só marcavam “sim”. */
export function trainingOf(system: SystemType, data: SheetData, skillId: string) {
  return number(data.training?.[skillId]) ?? (data.skills?.[skillId] ? (system === 'ORDEM_PARANORMAL' ? 5 : system === 'DND_5E' ? 1 : 0) : 0);
}

function base(system: SystemType, data: SheetData, attributeId: string | undefined, bonus: number, custom?: SheetAttribute[]) {
  if (!attributeId) return plus('1d20', bonus);
  const { value, percent } = attributeOf(system, data, attributeId, custom);
  if (percent) return '1d100';
  if (system === 'ORDEM_PARANORMAL') return plus(value > 1 ? `${value}d20kh1` : value === 1 ? '1d20' : '2d20kl1', bonus);
  return plus('1d20', (system === 'DND_5E' ? modifierOf(value) : value) + bonus);
}

export const attributeRoll = (system: SystemType, data: SheetData, attributeId: string, custom?: SheetAttribute[]) => base(system, data, attributeId, 0, custom);

const trained = (system: SystemType, data: SheetData, skillId: string) => trainingOf(system, data, skillId) * (system === 'DND_5E' ? proficiencyOf(data) : 1);

export const skillRoll = (system: SystemType, data: SheetData, skill: SheetSkill, custom?: SheetAttribute[]) => base(system, data, skill.linkedAttr, trained(system, data, skill.id), custom);

/** O número somado ao dado: no D&D inclui o atributo; no Ordem, o atributo vira quantidade de dados. */
export function skillBonus(system: SystemType, data: SheetData, skill: SheetSkill, custom?: SheetAttribute[]) {
  const attribute = skill.linkedAttr ? attributeOf(system, data, skill.linkedAttr, custom) : null;
  const fromAttribute = !attribute || attribute.percent || system === 'ORDEM_PARANORMAL' ? 0 : system === 'DND_5E' ? modifierOf(attribute.value) : attribute.value;
  return fromAttribute + trained(system, data, skill.id);
}

export const saveRoll = (data: SheetData, attributeId: string) => base('DND_5E', data, attributeId, data.saves?.[attributeId] ? proficiencyOf(data) : 0);

/** Só o que se soma: é o critério de desempate no combate. */
export function initiativeBonus(system: SystemType, data: SheetData) {
  const own = number(data.combat?.initiative);
  if (system === 'ORDEM_PARANORMAL') return trainingOf(system, data, 'iniciativa') + (own ?? 0);
  return own ?? (system === 'DND_5E' ? modifierOf(attributeOf(system, data, 'dex').value) : 0);
}

export function initiativeRoll(system: SystemType, data: SheetData) {
  return system === 'ORDEM_PARANORMAL' ? base(system, data, 'agilidade', initiativeBonus(system, data)) : plus('1d20', initiativeBonus(system, data));
}

export function attackRoll(system: SystemType, data: SheetData, attack: SheetAttackItem) {
  const bonus = number(attack.bonus) ?? 0;
  if (system !== 'ORDEM_PARANORMAL') return plus('1d20', bonus);
  const skillId = attack.test ?? 'luta';
  return base(system, data, skillId === 'pontaria' ? 'agilidade' : 'forca', trainingOf(system, data, skillId) + bonus);
}

export const defenseOf = (data: SheetData) => number(data.combat?.defense) ?? number(data.attributes?.ac);
export const passivePerception = (data: SheetData) => 10 + skillBonus('DND_5E', data, { id: 'perception', name: '', linkedAttr: 'wis' });

export type HitPoints = { current: number | null; max: number | null; temp: number };

export function hitPointsOf(data: SheetData): HitPoints {
  const old = number(data.attributes?.hp) ?? number(data.attributes?.pv);
  const max = number(data.vitals?.max) ?? old;
  return { current: number(data.vitals?.current) ?? max, max, temp: Math.max(0, number(data.vitals?.temp) ?? 0) };
}

export function damageVitals({ current, max, temp }: HitPoints, delta: number): HitPoints {
  if (current === null) return { current, max, temp };
  const absorbed = delta < 0 ? Math.min(temp, -delta) : 0;
  return { current: Math.max(0, Math.min(max ?? Number.POSITIVE_INFINITY, current + delta + absorbed)), max, temp: temp - absorbed };
}

/** Só troca a vida, sem perder esforço, sanidade e o que mais estiver nas medidas da ficha. */
export function withHitPoints(data: SheetData, { current, max, temp }: HitPoints): NonNullable<SheetData['vitals']> {
  return { ...data.vitals, ...(current === null ? {} : { current }), ...(max === null ? {} : { max }), ...(temp || data.vitals?.temp ? { temp } : {}) };
}

/** Voltar a ter vida zera os testes contra a morte. */
export function hitPointPatch(data: SheetData, life: HitPoints): Partial<SheetData> {
  return { vitals: withHitPoints(data, life), ...(life.current && data.deathSaves ? { deathSaves: { success: 0, failure: 0 } } : {}) };
}

export const usesMaxOf = (item: SheetAbilityItem) => number(item.usesMax) ?? number(item.uses) ?? 0;

export function useAbility(item: SheetAbilityItem, step: 1 | -1): SheetAbilityItem {
  const usesMax = usesMaxOf(item);
  return { ...item, usesMax, uses: Math.max(0, Math.min(usesMax, (number(item.uses) ?? usesMax) + step)) };
}

export type RestKind = 'short' | 'long';
export const REST_LABELS: Record<SystemType, Record<RestKind, string>> = {
  DND_5E: { short: 'Descanso curto', long: 'Descanso longo' },
  ORDEM_PARANORMAL: { short: 'Nova cena', long: 'Dormir' },
  CUSTOM: { short: 'Descanso curto', long: 'Descanso longo' }
};

/** Só as partes da ficha que o descanso muda. */
export function restSheet(system: SystemType, data: SheetData, kind: RestKind): Partial<SheetData> {
  const next: Partial<SheetData> = {};
  if (data.abilities?.length) next.abilities = data.abilities.map((item) => usesMaxOf(item) && (kind === 'long' || item.recharge === 'short') ? { ...item, uses: usesMaxOf(item) } : item);
  if (kind === 'short') return next;
  const life = hitPointsOf(data);
  if (system === 'ORDEM_PARANORMAL') {
    const limit = Math.max(1, Math.ceil((number(data.level) ?? 5) / 5));
    const effort = number(data.vitals?.secondaryCurrent);
    next.vitals = { ...withHitPoints(data, damageVitals(life, limit)), ...(effort === null ? {} : { secondaryCurrent: Math.min(number(data.vitals?.peMax) ?? Number.POSITIVE_INFINITY, effort + limit) }) };
    return next;
  }
  if (life.max !== null) next.vitals = withHitPoints(data, { current: life.max, max: life.max, temp: 0 });
  if (data.slots) next.slots = Object.fromEntries(Object.entries(data.slots).map(([level, slot]) => [level, { ...slot, used: 0 }]));
  if (data.deathSaves) next.deathSaves = { success: 0, failure: 0 };
  return next;
}

const TIMED = /\s\((\d{1,3})\)$/;
const shift = (condition: string, step: number) => condition.replace(TIMED, (_, rounds: string) => ` (${Number(rounds) + step})`);
/** “Cego (2)” dura mais dois turnos de quem está cego. */
export const tickConditions = (conditions: string[]) => conditions.map((item) => shift(item, -1)).filter((item) => !item.endsWith(' (0)'));
export const untickConditions = (conditions: string[]) => conditions.map((item) => shift(item, 1));

export const CONDITIONS: Record<SystemType, string[]> = {
  DND_5E: ['Agarrado', 'Amedrontado', 'Atordoado', 'Caído', 'Cego', 'Concentração', 'Enfeitiçado', 'Envenenado', 'Impedido', 'Inconsciente', 'Incapacitado', 'Invisível', 'Paralisado', 'Petrificado', 'Surdo'],
  ORDEM_PARANORMAL: ['Abalado', 'Agarrado', 'Alquebrado', 'Apavorado', 'Atordoado', 'Caído', 'Cego', 'Confuso', 'Debilitado', 'Desprevenido', 'Em chamas', 'Enlouquecendo', 'Enjoado', 'Envenenado', 'Exausto', 'Fascinado', 'Fraco', 'Imóvel', 'Inconsciente', 'Lento', 'Machucado', 'Morrendo', 'Paralisado', 'Perturbado', 'Sangrando', 'Surdo', 'Surpreendido', 'Vulnerável'],
  CUSTOM: ['Agarrado', 'Atordoado', 'Caído', 'Cego', 'Envenenado', 'Imóvel', 'Inconsciente', 'Invisível', 'Sangrando']
};
