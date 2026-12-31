'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Pencil, Trash2 } from 'lucide-react';
import { TimelineEventModal } from '@/components/TimelineEventModal';
import { timelineApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAction } from '@/hooks/useAction';
import { useToast } from '@/components/ui/ToastProvider';
import type { TimelineEventItem } from '@/types';
import { formatCalendarDate } from '@/lib/calendarDate';
import { Panel } from '@/components/ui/Panel';
import rows from '@/components/ui/Rows.module.css';
import styles from './page.module.css';

export default function TimelinePage() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? '';
  const [events, setEvents] = useState<TimelineEventItem[] | null>(null);
  const [modalEvent, setModalEvent] = useState<TimelineEventItem | 'new' | null>(null);
  const { toast } = useToast();
  const run = useAction();
  const confirm = useConfirm();

  async function load() {
    await run(async () => setEvents(await timelineApi.list(campaignId)), 'Não foi possível carregar a linha do tempo');
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function removeEvent(event: TimelineEventItem) {
    if (!(await confirm({ title: 'Excluir evento?', message: `“${event.title}” sai da linha do tempo. Não dá para desfazer.`, confirmLabel: 'Excluir evento' }))) return;
    if (await run(() => timelineApi.remove(event.id), 'Não foi possível excluir o evento', 'Evento excluído')) void load();
  }

  async function togglePublished(event: TimelineEventItem) {
    try {
      const updated = await timelineApi.update(event.id, { isPublished: !event.isPublished });
      setEvents((current) => (current ?? []).map((item) => item.id === updated.id ? updated : item));
      toast({ tone: updated.isPublished ? 'success' : 'info', title: updated.isPublished ? 'Evento publicado' : 'Evento retirado', message: updated.isPublished ? 'O evento agora pode aparecer para os jogadores.' : 'O evento voltou a ser um rascunho privado.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível alterar a publicação', message: error instanceof Error ? error.message : 'Tente novamente.' });
    }
  }

  return (
    <div>
      <PageHeader title="Linha do tempo" actions={<Button onClick={() => setModalEvent('new')}>Novo evento</Button>} />
      <Panel title="Acontecimentos da história" action={events && events.length > 0 ? <span>{events.filter((event) => event.isPublished).length} de {events.length} visíveis para os jogadores</span> : undefined}>
        {!events ? <Skeleton height={120} radius="lg" /> : events.length === 0 ? <p className={styles.muted}>Nenhum evento ainda. Registre os marcos da história e publique só os que os jogadores já conhecem.</p> : (
          <ol className={rows.rows}>
            {events.map((event) => (
              <li key={event.id} className={`${rows.row} ${styles.event}`}>
                <time dateTime={event.happenedAt}>{formatCalendarDate(event.happenedAt)}</time>
                <span className={styles.what}><b>{event.title}</b>{event.file && <Link href={`/campaigns/${campaignId}/arquivos/${event.file.id}` as never}>{event.file.name}</Link>}</span>
                <button type="button" className={`${styles.publish} ${event.isPublished ? styles.on : ''}`} onClick={() => void togglePublished(event)} aria-pressed={event.isPublished} aria-label={event.isPublished ? 'Retirar evento da publicação' : 'Publicar evento'}>{event.isPublished ? 'todos veem' : 'só você'}</button>
                <button type="button" className={rows.icon} onClick={() => setModalEvent(event)} aria-label="Editar evento"><Pencil size={14} /></button>
                <button type="button" className={rows.icon} onClick={() => void removeEvent(event)} aria-label="Excluir evento"><Trash2 size={14} /></button>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      {modalEvent && (
        <TimelineEventModal
          campaignId={campaignId}
          event={modalEvent === 'new' ? undefined : modalEvent}
          onClose={() => setModalEvent(null)}
          onSaved={() => {
            setModalEvent(null);
            load();
          }}
        />
      )}
    </div>
  );
}
