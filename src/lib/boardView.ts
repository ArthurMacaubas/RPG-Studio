export type BoardPoint = { x: number; y: number };
export type BoardView = { pan: BoardPoint; zoom: number };

export const DEFAULT_BOARD_VIEW: BoardView = { pan: { x: 60, y: 40 }, zoom: 1 };

export function clampZoom(zoom: number) {
  return Math.min(2, Math.max(0.3, zoom));
}

/** Muda o zoom mantendo parado o que está sob `point` (coordenadas da área visível). */
export function zoomAround(view: BoardView, point: BoardPoint, zoom: number): BoardView {
  const next = clampZoom(zoom);
  const ratio = next / view.zoom;
  return { zoom: next, pan: { x: point.x - (point.x - view.pan.x) * ratio, y: point.y - (point.y - view.pan.y) * ratio } };
}

/** Enquadra todos os cartões, sem ampliar além de 100%. */
export function fitNodes(nodes: BoardPoint[], area: { width: number; height: number }, node: { width: number; height: number }): BoardView {
  if (nodes.length === 0 || !area.width || !area.height) return DEFAULT_BOARD_VIEW;
  const margin = 32;
  const left = Math.min(...nodes.map((item) => item.x));
  const top = Math.min(...nodes.map((item) => item.y));
  const width = Math.max(...nodes.map((item) => item.x)) + node.width - left;
  const height = Math.max(...nodes.map((item) => item.y)) + node.height - top;
  const zoom = clampZoom(Math.min(1, (area.width - margin * 2) / width, (area.height - margin * 2) / height));
  return { zoom, pan: { x: area.width / 2 - (left + width / 2) * zoom, y: area.height / 2 - (top + height / 2) * zoom } };
}
