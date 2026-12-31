import Link from 'next/link';
import { DungeonPlan } from '@/components/DungeonPlan';
import { libraryHref } from '@/lib/campaignNavigation';
import { CAMPAIGN_PLAN, CAMPAIGN_ROOMS } from '@/lib/dungeonPlan';
import type { FileType } from '@/types';
import styles from './CampaignMap.module.css';

const percent = (value: number, total: number) => `${(value / total) * 100}%`;

/** A campanha como planta: cada sala leva à Biblioteca já filtrada. Sala vazia fica às escuras. */
export function CampaignMap({ campaignId, counts }: { campaignId: string; counts: Partial<Record<FileType, number>> }) {
  return (
    <nav className={styles.map} aria-label="Mapa da campanha">
      <DungeonPlan plan={CAMPAIGN_PLAN} id="campanha" fit="fill" />
      {CAMPAIGN_ROOMS.map(({ type, label, rect }) => {
        const count = counts[type] ?? 0;
        return (
          <Link
            key={type}
            href={libraryHref(campaignId, type) as never}
            className={`${styles.room} ${count ? '' : styles.roomEmpty}`}
            style={{ left: percent(rect.x, CAMPAIGN_PLAN.cols), top: percent(rect.y, CAMPAIGN_PLAN.rows), width: percent(rect.w, CAMPAIGN_PLAN.cols), height: percent(rect.h, CAMPAIGN_PLAN.rows) }}
          >
            {/* O espaço separa o rótulo do número para quem usa leitor de tela. */}
            <span className={styles.label}>{label}</span>{' '}
            <span className={styles.count}>{count || <span className={styles.none}>vazia</span>}</span>
          </Link>
        );
      })}
    </nav>
  );
}
