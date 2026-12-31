import { describe, expect, it } from 'vitest';
import { LIBRARY_TYPES } from './campaignNavigation';
import { CAMPAIGN_PLAN, CAMPAIGN_ROOMS, generatePlan, type Plan, type PlanRect } from './dungeonPlan';

const overlaps = (a: PlanRect, b: PlanRect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const touches = (a: PlanRect, b: PlanRect) => overlaps({ x: a.x - 0.5, y: a.y - 0.5, w: a.w + 1, h: a.h + 1 }, b);

function expectWalkable(plan: Plan) {
  for (const rect of [...plan.rooms, ...plan.corridors]) {
    expect(rect.w).toBeGreaterThan(0);
    expect(rect.h).toBeGreaterThan(0);
    expect(rect.x + rect.w).toBeLessThanOrEqual(plan.cols);
    expect(rect.y + rect.h).toBeLessThanOrEqual(plan.rows);
  }
  plan.rooms.forEach((room, index) => plan.rooms.slice(index + 1).forEach((other) => expect(overlaps(room, other)).toBe(false)));
  for (const corridor of plan.corridors) expect(plan.rooms.filter((room) => touches(corridor, room))).toHaveLength(2);
}

describe('plantas', () => {
  it('a planta da campanha tem uma sala para cada tipo principal da Biblioteca', () => {
    expect(CAMPAIGN_ROOMS.map((room) => room.type).sort()).toEqual(LIBRARY_TYPES.map((item) => item.type).sort());
    expectWalkable(CAMPAIGN_PLAN);
  });

  it('as capas são sempre iguais para a mesma campanha e diferentes entre campanhas', () => {
    expect(generatePlan('a', 4, 2)).toEqual(generatePlan('a', 4, 2));
    expect(generatePlan('a', 4, 2)).not.toEqual(generatePlan('b', 4, 2));
    for (let seed = 0; seed < 200; seed += 1) expectWalkable(generatePlan(`campanha-${seed}`, 5, 2));
  });
});
