import type { FileType } from '@/types';

/** Retângulo em quadrados do mapa: posição, largura e altura. */
export type PlanRect = { x: number; y: number; w: number; h: number };
export type Plan = { cols: number; rows: number; rooms: PlanRect[]; corridors: PlanRect[] };

/** Planta fixa da Visão geral: cada sala é um tipo de arquivo, sempre no mesmo lugar para a pessoa decorar. */
export const CAMPAIGN_ROOMS: { type: FileType; label: string; rect: PlanRect }[] = [
  { type: 'CHARACTER', label: 'Personagens', rect: { x: 1, y: 1, w: 13, h: 8 } },
  { type: 'NPC', label: 'NPCs', rect: { x: 17, y: 1, w: 12, h: 6 } },
  { type: 'THREAT', label: 'Ameaças', rect: { x: 33, y: 1, w: 14, h: 9 } },
  { type: 'LOCATION', label: 'Locais', rect: { x: 1, y: 12, w: 10, h: 13 } },
  { type: 'CLUE', label: 'Pistas', rect: { x: 14, y: 10, w: 15, h: 8 } },
  { type: 'OBJECT', label: 'Objetos', rect: { x: 33, y: 13, w: 14, h: 5 } },
  { type: 'PUZZLE', label: 'Puzzles', rect: { x: 14, y: 20, w: 9, h: 5 } },
  { type: 'DOCUMENT', label: 'Documentos', rect: { x: 25, y: 20, w: 11, h: 5 } },
  { type: 'EVENT', label: 'Eventos', rect: { x: 38, y: 20, w: 9, h: 5 } }
];

export const CAMPAIGN_PLAN: Plan = {
  cols: 48,
  rows: 26,
  rooms: CAMPAIGN_ROOMS.map((room) => room.rect),
  corridors: [
    { x: 14, y: 3, w: 3, h: 2 },
    { x: 29, y: 3, w: 4, h: 2 },
    { x: 4, y: 9, w: 2, h: 3 },
    { x: 21, y: 7, w: 2, h: 3 },
    { x: 11, y: 14, w: 3, h: 2 },
    { x: 29, y: 14, w: 4, h: 2 },
    { x: 39, y: 10, w: 2, h: 3 },
    { x: 17, y: 18, w: 2, h: 2 },
    { x: 26, y: 18, w: 2, h: 2 },
    { x: 42, y: 18, w: 2, h: 2 },
    { x: 36, y: 22, w: 2, h: 1 }
  ]
};

function random(seed: string) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5;
    return ((state ^ (state >>> 13)) >>> 0) / 4294967296;
  };
}

const SLOT = 10;

/** Capa de uma campanha: a mesma semente sempre desenha a mesma masmorra. */
export function generatePlan(seed: string, slotsX: number, slotsY: number): Plan {
  const next = random(seed);
  const between = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const rooms: PlanRect[] = [];
  const corridors: PlanRect[] = [];
  const at = (x: number, y: number) => rooms[y * slotsX + x]!;

  for (let y = 0; y < slotsY; y += 1) {
    for (let x = 0; x < slotsX; x += 1) {
      // Toda sala cobre o centro do seu espaço; assim os corredores retos sempre a encontram.
      const [left, right, up, down] = [between(2, 4), between(2, 4), between(2, 4), between(2, 4)];
      rooms.push({ x: x * SLOT + 5 - left, y: y * SLOT + 5 - up, w: left + right, h: up + down });
    }
  }
  for (let y = 0; y < slotsY; y += 1) {
    for (let x = 0; x < slotsX; x += 1) {
      const room = at(x, y);
      if (x + 1 < slotsX && (y === 0 || next() > 0.35)) {
        const start = room.x + room.w;
        corridors.push({ x: start, y: y * SLOT + 4, w: at(x + 1, y).x - start, h: between(1, 2) });
      }
      if (y + 1 < slotsY && (x === 0 || next() > 0.45)) {
        const start = room.y + room.h;
        corridors.push({ x: x * SLOT + 4, y: start, w: between(1, 2), h: at(x, y + 1).y - start });
      }
    }
  }
  return { cols: slotsX * SLOT, rows: slotsY * SLOT, rooms, corridors };
}
