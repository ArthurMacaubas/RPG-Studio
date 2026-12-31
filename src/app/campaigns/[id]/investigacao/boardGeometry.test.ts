import { describe, expect, it } from 'vitest';
import type { BoardEdgeItem, BoardNodeItem } from '@/types';
import { boardGeometry, curveBetween, NODE_HEIGHT, NODE_WIDTH } from './boardGeometry';

const node = (id: string, x: number, y: number) => ({ id, fileId: `ficha-${id}`, x, y }) as BoardNodeItem;
const edge = (fromNodeId: string, toNodeId: string, curve = 0) => ({ id: 'fio', fromNodeId, toNodeId, curve }) as BoardEdgeItem;
const nodes = [node('a', 0, 0), node('b', 400, 0)];

describe('geometria do quadro', () => {
  it('liga as bordas das fichas e põe o rótulo no meio', () => {
    const line = boardGeometry(nodes, []).edge(edge('a', 'b'));
    const middle = NODE_HEIGHT / 2;
    expect(line.path).toBe(`M ${NODE_WIDTH + 7} ${middle} Q ${200 + NODE_WIDTH / 2} ${middle} 393 ${middle}`);
    expect(line).toMatchObject({ labelX: 200 + NODE_WIDTH / 2, labelY: middle });
  });

  it('afasta a relação do fio que liga as mesmas fichas, em qualquer sentido', () => {
    const labelY = (edges: BoardEdgeItem[]) => boardGeometry(nodes, edges).officialRelationshipGeometry('ficha-a', 'ficha-b').labelY;
    expect(labelY([edge('b', 'a')])).toBe(labelY([edge('a', 'b')]));
    expect(labelY([edge('b', 'a')])).toBeGreaterThan(labelY([]));
  });

  it('não produz números inválidos com fichas sobrepostas', () => {
    expect(curveBetween({ x: 5, y: 5 }, { x: 5, y: 5 }, 64).path).not.toContain('NaN');
  });
});
