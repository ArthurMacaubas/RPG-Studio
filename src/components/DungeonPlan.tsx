import type { Plan, PlanRect } from '@/lib/dungeonPlan';
import styles from './DungeonPlan.module.css';

const box = (rect: PlanRect) => ({ x: rect.x, y: rect.y, width: rect.w, height: rect.h });

function Door({ corridor }: { corridor: PlanRect }) {
  const horizontal = corridor.w >= corridor.h;
  return <rect className={styles.door} {...(horizontal
    ? { x: corridor.x - 0.2, y: corridor.y + 0.15, width: 0.4, height: corridor.h - 0.3 }
    : { x: corridor.x + 0.15, y: corridor.y - 0.2, width: corridor.w - 0.3, height: 0.4 })} />;
}

/** Desenho decorativo de uma planta. `id` precisa ser único na página por causa das texturas do SVG. */
export function DungeonPlan({ plan, id, className = '', fit = 'slice' }: { plan: Plan; id: string; className?: string; fit?: 'slice' | 'fill' }) {
  const areas = [...plan.corridors, ...plan.rooms];
  return (
    <svg className={`${styles.plan} ${className}`} viewBox={`0 0 ${plan.cols} ${plan.rows}`} preserveAspectRatio={fit === 'fill' ? 'none' : 'xMidYMid slice'} aria-hidden="true" focusable="false">
      <defs>
        <pattern id={`${id}-hatch`} width="0.5" height="0.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line className={styles.hatch} x1="0" y1="0" x2="0" y2="0.5" />
        </pattern>
        <pattern id={`${id}-grid`} width="1" height="1" patternUnits="userSpaceOnUse">
          <path className={styles.grid} d="M1 0H0V1" />
        </pattern>
      </defs>
      <g fill="none" stroke={`url(#${id}-hatch)`} strokeWidth="1.7" strokeLinejoin="round">
        {areas.map((rect, index) => <rect key={index} {...box(rect)} />)}
      </g>
      <g className={styles.walls}>{areas.map((rect, index) => <rect key={index} {...box(rect)} />)}</g>
      <g className={styles.floor}>{areas.map((rect, index) => <rect key={index} {...box(rect)} />)}</g>
      <g fill={`url(#${id}-grid)`}>{areas.map((rect, index) => <rect key={index} {...box(rect)} />)}</g>
      {plan.corridors.map((corridor, index) => <Door key={index} corridor={corridor} />)}
    </svg>
  );
}
