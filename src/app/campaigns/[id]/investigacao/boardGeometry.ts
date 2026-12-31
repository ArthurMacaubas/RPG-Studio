import type { BoardEdgeItem, BoardNodeItem } from '@/types';

export const NODE_WIDTH = 150;
export const NODE_HEIGHT = 54;

type Point = { x: number; y: number };

export function nodeCenter(node?: Pick<BoardNodeItem, 'x' | 'y'>): Point {
  return node ? { x: node.x + NODE_WIDTH / 2, y: node.y + NODE_HEIGHT / 2 } : { x: 0, y: 0 };
}

/** Curva entre dois pontos; `curve` afasta o meio da linha reta. O rótulo fica no ponto médio da curva. */
export function curveBetween(from: Point, to: Point, curve: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  const controlX = (from.x + to.x) / 2 - (dy / length) * curve;
  const controlY = (from.y + to.y) / 2 + (dx / length) * curve;
  return {
    labelX: (from.x + 2 * controlX + to.x) / 4,
    labelY: (from.y + 2 * controlY + to.y) / 4,
    path: `M ${from.x} ${from.y} Q ${controlX} ${controlY} ${to.x} ${to.y}`
  };
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Índices montados uma vez por desenho, em vez de procurar a ficha a cada ligação. */
export function boardGeometry(nodes: BoardNodeItem[], edges: BoardEdgeItem[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const byFile = new Map(nodes.map((node) => [node.fileId, node]));
  const wired = new Set(edges.map((edge) => pairKey(edge.fromNodeId, edge.toNodeId)));
  return {
    nodeOfFile: (fileId: string) => byFile.get(fileId),
    edge: (edge: BoardEdgeItem) => curveBetween(nodeCenter(byId.get(edge.fromNodeId)), nodeCenter(byId.get(edge.toNodeId)), edge.curve ?? 0),
    officialRelationshipGeometry(sourceId: string, targetId: string) {
      const source = byFile.get(sourceId);
      const target = byFile.get(targetId);
      // Com um fio entre as mesmas fichas, a relação faz uma curva maior para os dois continuarem clicáveis.
      const hasWire = Boolean(source && target && wired.has(pairKey(source.id, target.id)));
      return curveBetween(nodeCenter(source), nodeCenter(target), hasWire ? 64 : 18);
    }
  };
}
