'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { PlayerBriefingTimeline } from '@/components/PlayerBriefingTimeline';
import { PlayerLibrary } from '@/components/PlayerLibrary';
import { PlayerRelationshipsPanel } from '@/components/PlayerRelationshipsPanel';
import { StatusPage } from '@/components/StatusPage';
import { ThemeButton } from '@/components/ThemeButton';
import { playerModeApi } from '@/lib/api';
import { cssUrl, isWarm, resolveCover } from '@/lib/cover';
import type { PublicCampaignData } from '@/types';
import styles from './page.module.css';

/** Página do link público: a capa da campanha e tudo o que o Mestre liberou para todos. */
export default function PlayerPublicPage({ params }: { params: { shareSlug: string } }) {
  const [data, setData] = useState<PublicCampaignData | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    playerModeApi.getPublic(params.shareSlug).then(setData).catch(() => setNotFound(true));
  }, [params.shareSlug]);

  if (notFound) return <StatusPage title="Este link não está mais no ar" message="Peça ao Mestre um novo endereço da campanha.">{null}</StatusPage>;
  if (!data) return <main className={styles.loading} role="status" aria-label="Abrindo a campanha"><BrandMark size={64} /></main>;

  const cover = resolveCover(data.campaign.coverImage, data.campaign.id);
  return (
    <>
      <style>{`html:root{--hb:${cover.hues[0]};--ha:${cover.hues[1]}}`}</style>
      <header className={`cinema ${styles.hero}`} data-warm={isWarm(cover.hues[0])}>
        <div className={styles.cover} style={{ backgroundImage: cssUrl(cover.src), '--focus': `${cover.focus}%` } as CSSProperties} aria-hidden="true" />
        <div className={styles.title}><h1>{data.campaign.name}</h1>{data.campaign.description && <p>{data.campaign.description}</p>}</div>
      </header>
      <main className={styles.content}>
        <PlayerBriefingTimeline briefing={data.briefing} timeline={data.timeline} />
        <PlayerLibrary files={data.files} />
        <PlayerRelationshipsPanel relationships={data.relationships} />
        <footer className={styles.footer}><BrandMark size={24} /> RPG Studio, por Arthur Macaúbas <ThemeButton /></footer>
      </main>
    </>
  );
}
