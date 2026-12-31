import type { CSSProperties } from 'react';

/** Matizes de fundo e de destaque, de 0 a 359. Toda a paleta do site nasce destes dois números. */
export type Hues = [background: number, accent: number];

export const COVER_ARTS = [
  { slug: 'farol', label: 'Farol', hues: [338, 27], focus: 69 },
  { slug: 'bosque', label: 'Bosque', hues: [178, 137], focus: 62 },
  { slug: 'cidade', label: 'Cidade', hues: [26, 64], focus: 60 },
  { slug: 'cripta', label: 'Cripta', hues: [256, 85], focus: 62 },
  { slug: 'deserto', label: 'Deserto', hues: [54, 74], focus: 72 },
  { slug: 'montanha', label: 'Montanha', hues: [270, 273], focus: 73 }
] as const satisfies readonly { slug: string; label: string; hues: Hues; focus: number }[];

export const CAMPAIGN_COLORS: { label: string; hues: Hues }[] = [
  { label: 'Coral', hues: [338, 27] },
  { label: 'Âmbar', hues: [40, 74] },
  { label: 'Dourado', hues: [256, 85] },
  { label: 'Verde', hues: [178, 137] },
  { label: 'Turquesa', hues: [220, 190] },
  { label: 'Azul', hues: [262, 238] },
  { label: 'Violeta', hues: [270, 290] },
  { label: 'Rosa', hues: [310, 350] }
];

/** Fora de uma campanha: noite azulada e luz âmbar. */
export const DEFAULT_HUES: Hues = [280, 78];
export const MAX_COVER_LENGTH = 900_000;

const ART_PREFIX = 'arte:';
const HUES_SUFFIX = /#cor=(\d{1,3})-(\d{1,3})$/;
const UPLOADED = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+=*$/i;
const PRESENTED = /^\/api\/campaigns\/[\w-]+\/capa(?:\?v=\w+)?$/;

export type Cover = {
  /** Valor gravado, sem a cor. */
  source: string;
  src: string;
  /** Versão leve, para miniaturas. */
  thumb: string;
  art: string | null;
  focus: number;
  hues: Hues;
  /** A cor foi escolhida à mão ou calculada da imagem enviada. */
  hasOwnHues: boolean;
};

function isExternalImage(value: string) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function split(value: string | null | undefined) {
  const match = HUES_SUFFIX.exec(value ?? '');
  const hues: Hues | null = match ? [Number(match[1]) % 360, Number(match[2]) % 360] : null;
  return { source: match ? value!.slice(0, match.index) : value ?? '', hues };
}

/** Campanha sem capa escolhida recebe sempre a mesma arte pronta. */
function artFor(seed: string) {
  let hash = 0;
  for (const letter of seed) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return COVER_ARTS[hash % COVER_ARTS.length]!;
}

/** Lê o valor gravado. Qualquer coisa fora do esperado cai na arte pronta: o valor pode vir de um arquivo importado. */
export function resolveCover(value: string | null | undefined, seed: string): Cover {
  const { source, hues } = split(value);
  if (PRESENTED.test(source) || UPLOADED.test(source) || isExternalImage(source)) {
    return { source, src: source, thumb: source, art: null, focus: 50, hues: hues ?? DEFAULT_HUES, hasOwnHues: Boolean(hues) };
  }
  const art = COVER_ARTS.find(({ slug }) => source === ART_PREFIX + slug) ?? artFor(seed);
  return { source: ART_PREFIX + art.slug, src: `/capas/${art.slug}.webp`, thumb: `/capas/${art.slug}-p.webp`, art: art.slug, focus: art.focus, hues: hues ?? art.hues, hasOwnHues: Boolean(hues) };
}

export function buildCover(source: string, hues?: Hues | null) {
  return hues ? `${source}#cor=${Math.round(hues[0])}-${Math.round(hues[1])}` : source;
}

export function isStorableCover(value: string) {
  if (value.length > MAX_COVER_LENGTH) return false;
  const { source } = split(value);
  return COVER_ARTS.some(({ slug }) => source === ART_PREFIX + slug) || UPLOADED.test(source) || isExternalImage(source);
}

export function coverStyle({ hues, focus }: Pick<Cover, 'hues' | 'focus'>) {
  return { '--hb': hues[0], '--ha': hues[1], '--foco': `${focus}%` } as CSSProperties;
}

/** Matizes de amarelo a verde, que pedem um fundo menos saturado nas telas de capa cheia. */
export const isWarm = (hue: number) => hue > 40 && hue < 115;

/** Endereço pronto para `background-image`, seguro mesmo com aspas ou parênteses. */
export const cssUrl = (src: string) => `url(${JSON.stringify(src)})`;
