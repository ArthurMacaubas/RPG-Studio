import { describe, expect, it } from 'vitest';
import { DEFAULT_HUES } from './cover';
import { huesFromPixels } from './coverImage';

const pixels = (...colors: [number, number, number][]) => colors.flatMap((color) => [...color, 255]);

describe('cores tiradas da capa', () => {
  it('usa o escuro como fundo e o claro colorido como destaque', () => {
    const [background, accent] = huesFromPixels(pixels([10, 20, 60], [12, 24, 70], [10, 20, 60], [255, 150, 40]));
    expect(background).toBeGreaterThan(245);
    expect(background).toBeLessThan(280);
    expect(accent).toBeGreaterThan(45);
    expect(accent).toBeLessThan(75);
  });

  it('fica com as cores do site quando a imagem é cinza ou vazia', () => {
    expect(huesFromPixels(pixels([20, 20, 20], [200, 200, 200]))).toEqual(DEFAULT_HUES);
    expect(huesFromPixels([])).toEqual(DEFAULT_HUES);
  });
});
