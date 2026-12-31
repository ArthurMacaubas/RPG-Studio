'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Plus, Pencil, Trash2, ExternalLink, Eye, EyeOff } from 'lucide-react';
import { TimelineEventModal } from '@/components/TimelineEventModal';
import { timelineApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAction } from '@/hooks/useAction';
import { useToast } from '@/components/ui/ToastProvider';
import type { TimelineEventItem } from '@/types';
import styles from './page.module.css';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
}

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
    <div className={styles.page}>
      <PageHeader title="Linha do tempo" description="Os acontecimentos da história, em ordem. Os jogadores só veem os que você publicar." actions={<Button icon={<Plus size={15} />} onClick={() => setModalEvent('new')}>Novo evento</Button>} />

      {!events ? <Skeleton height={120} radius="lg" /> : events.length === 0 ? (
        <EmptyState title="Nenhum evento ainda" description="Registre os marcos da história para montar a linha do tempo." />
      ) : (
        <div className={styles.track}>
          <div className={styles.trackLine} />
          {events.map((event) => (
            <div key={event.id} className={styles.eventRow}>
              <span className={styles.eventDot} />
              <div className={styles.eventCard}>
                <div className={styles.eventDate}>{formatDate(event.happenedAt)}</div>
                <div className={styles.eventTitleRow}>
                  <span className={styles.eventTitle}>{event.title}</span>
                  <div className={styles.eventActions}>
                    <button type="button" className={`${styles.publishButton} ${event.isPublished ? styles.publishButtonActive : ''}`} onClick={() => void togglePublished(event)} aria-pressed={event.isPublished} aria-label={event.isPublished ? 'Retirar evento da publicação' : 'Publicar evento'} title={event.isPublished ? 'Retirar da publicação' : 'Publicar evento'}>
                      {event.isPublished ? <Eye size={13} /> : <EyeOff size={13} />}
                      <span>{event.isPublished ? 'Publicado' : 'Rascunho'}</span>
                    </button>
                    <button type="button" className={styles.iconButton} onClick={() => setModalEvent(event)} aria-label="Editar evento">
                      <Pencil size={13} />
                    </button>
                    <button type="button" className={styles.iconButton} onClick={() => void removeEvent(event)} aria-label="Excluir evento">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                {event.file && (
                  <Link className={styles.eventFileLink} href={`/campaigns/${campaignId}/arquivos/${event.file.id}` as never}>
                    <ExternalLink size={11} />
                    {event.file.name}
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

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
