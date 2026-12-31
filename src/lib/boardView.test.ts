import { describe, expect, it } from 'vitest';
import { DEFAULT_BOARD_VIEW, fitNodes, zoomAround } from './boardView';

const size = { width: 150, height: 54 };

describe('visão do quadro', () => {
  it('mantém no lugar o ponto sob o cursor ao mudar o zoom', () => {
    const view = { pan: { x: 60, y: 40 }, zoom: 1 };
    const next = zoomAround(view, { x: 300, y: 200 }, 1.5);
    expect((300 - next.pan.x) / next.zoom).toBeCloseTo((300 - view.pan.x) / view.zoom);
    expect((200 - next.pan.y) / next.zoom).toBeCloseTo((200 - view.pan.y) / view.zoom);
  });

  it('respeita os limites de zoom sem deslocar a visão', () => {
    const view = { pan: { x: 10, y: 10 }, zoom: 2 };
    expect(zoomAround(view, { x: 100, y: 100 }, 9)).toEqual(view);
  });

  it('enquadra cartões distantes e não amplia poucos cartões', () => {
    const far = fitNodes([{ x: 1000, y: 1000 }, { x: 2000, y: 1500 }], { width: 800, height: 600 }, size);
    expect(1000 * far.zoom + far.pan.x).toBeGreaterThanOrEqual(0);
    expect(2150 * far.zoom + far.pan.x).toBeLessThanOrEqual(800);
    expect(fitNodes([{ x: 5000, y: 0 }], { width: 800, height: 600 }, size).zoom).toBe(1);
    expect(fitNodes([], { width: 800, height: 600 }, size)).toEqual(DEFAULT_BOARD_VIEW);
  });
});
