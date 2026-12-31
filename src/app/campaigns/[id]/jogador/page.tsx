'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LeaveCampaignButton } from '@/components/LeaveCampaignButton';
import { PageSkeleton } from '@/components/PageSkeleton';
import { PlayerBriefingTimeline } from '@/components/PlayerBriefingTimeline';
import { PlayerCharacterPanel } from '@/components/PlayerCharacterPanel';
import { PlayerCombatPanel } from '@/components/PlayerCombatPanel';
import { PlayerLibrary } from '@/components/PlayerLibrary';
import { PlayerRelationshipsPanel } from '@/components/PlayerRelationshipsPanel';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { useTable } from '@/components/TableProvider';
import { plural } from '@/lib/plural';
import { Tabs } from '@/components/ui/Tabs';
import { playerModeApi } from '@/lib/api';
import type { PublicCampaignData } from '@/types';
import styles from './page.module.css';

/** Área do jogador. O Mestre abre a mesma tela para conferir o que o link público mostra. */
export default function AuthenticatedPlayerPage({ params, searchParams }: { params: { id: string }; searchParams: { arquivo?: string | string[] } }) {
  const requestedFileId = typeof searchParams.arquivo === 'string' ? searchParams.arquivo : undefined;
  const [data, setData] = useState<PublicCampaignData | null>(null);
  const [error, setError] = useState(false);

  const [fresh, setFresh] = useState<string[]>([]);
  const { toast } = useToast();
  const discoveries = useTable().pulse?.discoveries;
  const seen = useRef<Set<string> | null>(null);
  const storageKey = `rpg:vistos:${params.id}`;

  const remember = useCallback((ids: string[]) => {
    seen.current = new Set([...(seen.current ?? []), ...ids]);
    try { localStorage.setItem(storageKey, JSON.stringify([...seen.current])); } catch { /* sem armazenamento, o aviso só vale nesta visita */ }
  }, [storageKey]);

  // Recarrega quando o Mestre revela algo. Na primeira visita nada é novo: tudo já estava lá.
  const revealed = useRef(0);
  useEffect(() => {
    playerModeApi.getAuthenticated(params.id).then((next) => {
      setData(next);
      setError(false);
      const ids = next.files.map((file) => file.id);
      if (!seen.current) {
        try { const stored = localStorage.getItem(storageKey); if (stored) seen.current = new Set(JSON.parse(stored) as string[]); } catch { /* recomeça a lista */ }
        if (!seen.current) remember(ids);
      }
      const unseen = ids.filter((id) => !seen.current!.has(id));
      setFresh(unseen);
      if (unseen.length > revealed.current) toast({ tone: 'info', title: `${plural(unseen.length, 'descoberta nova', 'descobertas novas')}`, message: next.files.find((file) => file.id === unseen[0])?.name });
      revealed.current = unseen.length;
    }).catch(() => setData((current) => { if (!current) setError(true); return current; }));
  }, [params.id, discoveries, remember, storageKey, toast]);

  const markSeen = useCallback((id: string) => {
    remember([id]);
    setFresh((list) => { const rest = list.filter((item) => item !== id); revealed.current = rest.length; return rest; });
  }, [remember]);

  if (error) return <><PageHeader title="Área do jogador" /><p className={styles.note}>O Mestre ainda não abriu a área dos jogadores desta campanha. Quando abrir, as descobertas aparecem aqui.</p></>;
  if (!data) return <PageSkeleton />;

  const hasMessages = Boolean(data.briefing) || data.timeline.length > 0;
  return (
    <div>
      <PageHeader title="Área do jogador" />
      {data.campaign.description && <p className={styles.note}>{data.campaign.description}</p>}
      <PlayerCombatPanel campaignId={params.id} />
      <Tabs label="Área do jogador" initialId={requestedFileId ? 'discoveries' : undefined} tabs={[
        { id: 'character', label: 'Meu personagem', content: <PlayerCharacterPanel campaignId={params.id} system={data.campaign.system} /> },
        { id: 'discoveries', label: fresh.length ? `Descobertas (${plural(fresh.length, 'nova', 'novas')})` : `Descobertas (${data.files.length})`, content: <><PlayerLibrary files={data.files} initialFileId={requestedFileId} freshIds={fresh} onOpen={markSeen} /><PlayerRelationshipsPanel relationships={data.relationships} /></> },
        ...(hasMessages ? [{ id: 'messages', label: 'Mensagens do Mestre', content: <PlayerBriefingTimeline briefing={data.briefing} timeline={data.timeline} /> }] : [])
      ]} />
      <LeaveCampaignButton campaignId={params.id} campaignName={data.campaign.name} />
    </div>
  );
}
