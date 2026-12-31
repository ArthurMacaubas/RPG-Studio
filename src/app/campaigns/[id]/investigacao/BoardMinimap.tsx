import { fileTypeColor } from '@/lib/fileTypeColor';
import type { BoardNodeItem } from '@/types';
import { NODE_HEIGHT, NODE_WIDTH } from './boardGeometry';
import styles from './page.module.css';

const WIDTH = 150;
const HEIGHT = 112;

/** Visão geral do quadro. Clicar leva a vista para o ponto; no teclado, “Ver tudo” faz o mesmo papel. */
export default function BoardMinimap({ nodes, pan, zoom, area, onMove }: { nodes: BoardNodeItem[]; pan: { x: number; y: number }; zoom: number; area: HTMLElement | null; onMove: (pan: { x: number; y: number }) => void }) {
  if (nodes.length < 2 || !area) return null;
  const view = { x: -pan.x / zoom, y: -pan.y / zoom, width: area.clientWidth / zoom, height: area.clientHeight / zoom };
  const left = Math.min(...nodes.map((node) => node.x)) - 60;
  const top = Math.min(...nodes.map((node) => node.y)) - 60;
  const width = Math.max(...nodes.map((node) => node.x + NODE_WIDTH)) + 60 - left;
  const height = Math.max(...nodes.map((node) => node.y + NODE_HEIGHT)) + 60 - top;

  return (
    <svg
      className={styles.minimap}
      width={WIDTH}
      height={HEIGHT}
      viewBox={`${left} ${top} ${width} ${height}`}
      aria-hidden="true"
      onClick={(event) => {
        const matrix = event.currentTarget.getScreenCTM();
        if (!matrix) return;
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        onMove({ x: area.clientWidth / 2 - point.x * zoom, y: area.clientHeight / 2 - point.y * zoom });
      }}
    >
      {nodes.map((node) => <rect key={node.id} x={node.x} y={node.y} width={NODE_WIDTH} height={NODE_HEIGHT} rx={6} fill={fileTypeColor(node.file.type)} />)}
      <rect className={styles.minimapView} x={view.x} y={view.y} width={view.width} height={view.height} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
