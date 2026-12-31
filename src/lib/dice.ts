export type DiceMode = 'normal' | 'advantage' | 'disadvantage';
type Term = { sign: 1 | -1; value: number } | { sign: 1 | -1; count: number; sides: number; keep?: { best: boolean; count: number } };
export type Die = { sides: number; value: number; kept: boolean };
export type DiceResult = { expression: string; dice: Die[]; modifier: number; total: number; /** Valor do d20 quando só um conta: 20 e 1 têm regra própria. */ natural: number | null };

const MAX_DICE = 100;
const MAX_SIDES = 1000;
const TERM = /^(\d*)d(\d+|%)(?:(kh|kl)(\d+))?$/;

/** Lê “2d6+1d4-1”, “4d6kh3” (mantém os 3 maiores), “2d20kl1” (o menor). Precisa de ao menos um dado. */
export function parseDice(text: string): Term[] | null {
  const compact = text.toLowerCase().replace(/\s+/g, '');
  if (!compact || compact.length > 80 || !/^[+-]?[^+-]+(?:[+-][^+-]+)*$/.test(compact)) return null;
  const terms: Term[] = [];
  let dice = 0;
  for (const part of compact.match(/[+-]?[^+-]+/g) ?? []) {
    const sign = part.startsWith('-') ? -1 : 1;
    const body = part.replace(/^[+-]/, '');
    if (/^\d{1,5}$/.test(body)) { terms.push({ sign, value: Number(body) }); continue; }
    const match = TERM.exec(body);
    if (!match) return null;
    const count = match[1] ? Number(match[1]) : 1;
    const sides = match[2] === '%' ? 100 : Number(match[2]);
    const keep = match[3] ? { best: match[3] === 'kh', count: Number(match[4]) } : undefined;
    dice += count;
    if (count < 1 || sides < 2 || sides > MAX_SIDES || dice > MAX_DICE || (keep && (keep.count < 1 || keep.count > count))) return null;
    terms.push({ sign, count, sides, ...(keep ? { keep } : {}) });
  }
  return dice ? terms : null;
}

function write(terms: Term[]) {
  return terms.map((term, index) => {
    const sign = term.sign < 0 ? '-' : index ? '+' : '';
    return sign + ('value' in term ? term.value : `${term.count}d${term.sides}${term.keep ? `${term.keep.best ? 'kh' : 'kl'}${term.keep.count}` : ''}`);
  }).join('');
}

/** `random(sides)` devolve de 1 até o número de lados. */
export function rollDice(expression: string, random: (sides: number) => number): DiceResult | null {
  const terms = parseDice(expression);
  if (!terms) return null;
  const dice: Die[] = [];
  let modifier = 0;
  let total = 0;
  for (const term of terms) {
    if ('value' in term) { modifier += term.sign * term.value; continue; }
    const rolled = Array.from({ length: term.count }, () => ({ sides: term.sides, value: random(term.sides), kept: !term.keep }));
    if (term.keep) {
      const { best, count } = term.keep;
      [...rolled].sort((a, b) => best ? b.value - a.value : a.value - b.value).slice(0, count).forEach((die) => { die.kept = true; });
    }
    dice.push(...rolled);
    total += term.sign * rolled.reduce((sum, die) => sum + (die.kept ? die.value : 0), 0);
  }
  const kept = dice.filter((die) => die.kept);
  return { expression: write(terms), dice, modifier, total: total + modifier, natural: kept.length === 1 && kept[0]!.sides === 20 ? kept[0]!.value : null };
}

/** Vantagem rola um d20 a mais e fica com o maior. Nos testes de vários d20, soma ou tira um dado. */
export function withMode(expression: string, mode: DiceMode) {
  const terms = parseDice(expression);
  const first = terms?.findIndex((term) => 'sides' in term && term.sides === 20) ?? -1;
  if (!terms || first < 0 || mode === 'normal') return expression;
  const { sign, count, keep } = terms[first] as Extract<Term, { sides: number }>;
  // Um d20 é o meio do caminho: acima dele vale o maior, abaixo o menor.
  const step = (keep && !keep.best ? 2 - count : count) + (mode === 'advantage' ? 1 : -1);
  const dice = step >= 1 ? step : 2 - step;
  terms[first] = { sign, count: dice, sides: 20, ...(dice > 1 ? { keep: { best: step >= 1, count: 1 } } : {}) };
  return write(terms);
}

export function criticalExpression(expression: string) {
  const terms = parseDice(expression);
  return terms ? write(terms.map((term) => 'value' in term ? term : { ...term, count: term.count * 2 })) : expression;
}

export const signed = (value: number) => `${value < 0 ? '' : '+'}${value}`;
/** “1d20” com bônus 0 continua “1d20”. */
export const plus = (expression: string, bonus: number) => bonus ? `${expression}${signed(bonus)}` : expression;

/** Separa o texto nas partes que viram botão de rolar: “2d8+4” e “+7 para acertar”. */
export function splitDice(text: string): { text: string; roll?: string }[] {
  const parts: { text: string; roll?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(/(?<![\w+-])(?:(\d{0,2}d\d{1,3}(?:\s?[+-]\s?\d{1,3}(?!\d*d))?)(?!\w)|([+-]\d{1,2})(?=\s(?:para|de) (?:acertar|ataque|atingir)|,\s?\d{0,2}d\d))/gi)) {
    const roll = match[1] ? match[1].replace(/\s/g, '').toLowerCase() : `1d20${match[2]}`;
    if (!parseDice(roll)) continue;
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[0], roll });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
