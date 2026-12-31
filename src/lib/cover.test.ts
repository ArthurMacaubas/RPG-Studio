import { describe, expect, it } from 'vitest';
import { buildCover, COVER_ARTS, isStorableCover, resolveCover } from './cover';

const upload = 'data:image/jpeg;base64,/9j/4AAQ==';

describe('capa da campanha', () => {
  it('sem capa, usa sempre a mesma arte pronta', () => {
    const first = resolveCover(null, 'campanha-1');
    expect(COVER_ARTS.map(({ slug }) => slug)).toContain(first.art);
    expect(resolveCover(null, 'campanha-1')).toEqual(first);
    expect(first.hasOwnHues).toBe(false);
  });

  it('lê a arte e a cor escolhidas', () => {
    expect(resolveCover('arte:bosque#cor=262-238', 'x')).toMatchObject({ art: 'bosque', src: '/capas/bosque.webp', hues: [262, 238], hasOwnHues: true });
    expect(resolveCover('arte:bosque', 'x')).toMatchObject({ hues: [178, 137] });
  });

  it('separa a cor do endereço da imagem enviada', () => {
    expect(resolveCover(buildCover(upload, [12.4, 40]), 'x')).toMatchObject({ src: upload, art: null, hues: [12, 40] });
    expect(resolveCover('/api/campaigns/c1/capa?v=ab12#cor=1-2', 'x')).toMatchObject({ src: '/api/campaigns/c1/capa?v=ab12', hues: [1, 2] });
  });

  it('não aceita nem exibe endereços que executariam código', () => {
    for (const value of ['javascript:alert(1)', 'data:text/html;base64,PGI+', 'data:image/svg+xml;base64,PHN2Zz4=', '"><script>', 'arte:inexistente']) {
      expect(isStorableCover(value), value).toBe(false);
      expect(resolveCover(value, 'x').src, value).toMatch(/^\/capas\//);
    }
  });

  it('aceita artes, envios e endereços da web, com limite de tamanho', () => {
    expect(isStorableCover('arte:farol#cor=1-2')).toBe(true);
    expect(isStorableCover(upload)).toBe(true);
    expect(isStorableCover('https://exemplo.com/capa.png')).toBe(true);
    expect(isStorableCover(`data:image/jpeg;base64,${'A'.repeat(1_000_000)}`)).toBe(false);
  });
});
