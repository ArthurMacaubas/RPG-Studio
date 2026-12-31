import type { PublicBriefing, PublicTimelineEvent } from '@/types';
import { formatCalendarDate } from '@/lib/calendarDate';
import { Panel } from '@/components/ui/Panel';
import styles from './PlayerBriefingTimeline.module.css';

/** Recado do Mestre e os marcos da história que ele tornou públicos. */
export function PlayerBriefingTimeline({ briefing, timeline }: { briefing: PublicBriefing | null; timeline: PublicTimelineEvent[] }) {
  if (!briefing && timeline.length === 0) return null;
  return (
    <div className={styles.wrapper}>
      {briefing && <Panel title={briefing.title}><p className={styles.body}>{briefing.body}</p></Panel>}
      {timeline.length > 0 && (
        <Panel title="Linha do tempo">
          <ol className={styles.events}>
            {timeline.map((event, index) => (
              <li key={`${event.happenedAt}-${event.title}-${index}`}>
                <time dateTime={event.happenedAt}>{formatCalendarDate(event.happenedAt)}</time>
                <span><b>{event.title}</b>{event.file && <small>{event.file.name}</small>}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}
