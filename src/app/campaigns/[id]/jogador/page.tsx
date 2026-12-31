'use client';

import { useEffect, useState } from 'react';
import { LeaveCampaignButton } from '@/components/LeaveCampaignButton';
import { PageSkeleton } from '@/components/PageSkeleton';
import { PlayerBriefingTimeline } from '@/components/PlayerBriefingTimeline';
import { PlayerCharacterPanel } from '@/components/PlayerCharacterPanel';
import { PlayerCombatPanel } from '@/components/PlayerCombatPanel';
import { PlayerLibrary } from '@/components/PlayerLibrary';
import { PlayerRelationshipsPanel } from '@/components/PlayerRelationshipsPanel';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { playerModeApi } from '@/lib/api';
import type { PublicCampaignData } from '@/types';
import styles from './page.module.css';

/** Área do jogador. O Mestre abre a mesma tela para conferir o que o link público mostra. */
export default function AuthenticatedPlayerPage({ params, searchParams }: { params: { id: string }; searchParams: { arquivo?: string | string[] } }) {
  const requestedFileId = typeof searchParams.arquivo === 'string' ? searchParams.arquivo : undefined;
  const [data, setData] = useState<PublicCampaignData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    playerModeApi.getAuthenticated(params.id).then(setData).catch(() => setError(true));
  }, [params.id]);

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
        { id: 'discoveries', label: `Descobertas (${data.files.length})`, content: <><PlayerLibrary files={data.files} initialFileId={requestedFileId} /><PlayerRelationshipsPanel relationships={data.relationships} /></> },
        ...(hasMessages ? [{ id: 'messages', label: 'Mensagens do Mestre', content: <PlayerBriefingTimeline briefing={data.briefing} timeline={data.timeline} /> }] : [])
      ]} />
      <LeaveCampaignButton campaignId={params.id} campaignName={data.campaign.name} />
    </div>
  );
}
