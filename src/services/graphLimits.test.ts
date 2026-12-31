import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/access', () => ({ assertCampaignRole: vi.fn() }));

import { simulateCampaignGraph } from './campaignHealthService';
import { findInvestigationPaths } from './investigationBoardPaths';

/** Camadas em que cada ficha aponta para todas da camada seguinte: os caminhos multiplicam a cada camada. */
function layers(depth: number, width: number) {
  const nodes = [{ id: 'start', name: 'Início', type: 'NOTE' }];
  const edges: Array<{ fromId: string; toId: string }> = [];
  let previous = ['start'];
  for (let layer = 0; layer < depth; layer += 1) {
    const current = Array.from({ length: width }, (_, index) => `${layer}-${index}`);
    current.forEach((id) => nodes.push({ id, name: id, type: 'NOTE' }));
    previous.forEach((fromId) => current.forEach((toId) => edges.push({ fromId, toId })));
    previous = current;
  }
  nodes.push({ id: 'end', name: 'Fim', type: 'NOTE' });
  previous.forEach((fromId) => edges.push({ fromId, toId: 'end' }));
  return { nodes, edges };
}

describe('campanhas muito conectadas', () => {
  it('analisa sem percorrer todos os caminhos possíveis', () => {
    const { nodes, edges } = layers(12, 4);
    const startedAt = performance.now();
    const result = simulateCampaignGraph(nodes, edges);
    expect(performance.now() - startedAt).toBeLessThan(500);
    expect(result.valid).toBe(true);
    expect(result.reachableFinals).toEqual(['end']);
    expect(result.paths.length).toBeLessThanOrEqual(100);
  });

  it('encontra todos os becos sem saída mesmo depois do limite de caminhos', () => {
    const { nodes, edges } = layers(12, 4);
    nodes.push({ id: 'beco', name: 'Beco', type: 'NOTE' });
    edges.push({ fromId: '11-3', toId: 'beco' });
    const result = simulateCampaignGraph(nodes.map((node) => node.id === 'end' ? { ...node, data: { isFinal: true } } : node), edges);
    expect(result.deadEnds).toEqual(['beco']);
    expect(result.valid).toBe(false);
  });

  it('procura caminhos no quadro sem travar quando o destino é inalcançável', () => {
    const { nodes, edges } = layers(12, 4);
    const startedAt = performance.now();
    const result = findInvestigationPaths({
      nodeFileIds: [...nodes.map((node) => node.id), 'ilha'],
      sourceFileId: 'start',
      targetFileId: 'ilha',
      mode: 'OFFICIAL',
      relationships: edges.map((edge, index) => ({ id: String(index), sourceId: edge.fromId, targetId: edge.toId, label: null, type: { key: 'x', name: 'x', directional: true } })) as never
    });
    expect(result.paths).toEqual([]);
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});
