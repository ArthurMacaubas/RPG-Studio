import type { BoardEdgeItem, BoardNodeItem } from '@/types';

export const NODE_WIDTH = 178;
export const NODE_HEIGHT = 52;

type Point = { x: number; y: number };

export function nodeCenter(node?: Pick<BoardNodeItem, 'x' | 'y'>): Point {
  return node ? { x: node.x + NODE_WIDTH / 2, y: node.y + NODE_HEIGHT / 2 } : { x: 0, y: 0 };
}

/** Espaço entre a borda do cartão e a ponta da linha. */
const GAP = 7;

/** Onde a linha que sai do centro cruza a borda do cartão. Cartões sobrepostos ficam com o centro. */
function edgeOfNode(center: Point, toward: Point): Point {
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const reach = Math.min((NODE_WIDTH / 2 + GAP) / Math.abs(dx || 1e-6), (NODE_HEIGHT / 2 + GAP) / Math.abs(dy || 1e-6));
  return reach >= 1 ? center : { x: center.x + dx * reach, y: center.y + dy * reach };
}

/** Curva entre dois cartões, de borda a borda; `curve` afasta o meio da linha reta. O rótulo fica no meio da curva. */
export function curveBetween(from: Point, to: Point, curve: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  const controlX = (from.x + to.x) / 2 - (dy / length) * curve;
  const controlY = (from.y + to.y) / 2 + (dx / length) * curve;
  const control = { x: controlX, y: controlY };
  const start = edgeOfNode(from, control);
  const end = edgeOfNode(to, control);
  return {
    labelX: (start.x + 2 * controlX + end.x) / 4,
    labelY: (start.y + 2 * controlY + end.y) / 4,
    path: `M ${start.x} ${start.y} Q ${controlX} ${controlY} ${end.x} ${end.y}`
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
