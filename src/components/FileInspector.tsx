'use client';
/* eslint-disable @next/next/no-img-element -- anexos podem ser URLs externas ou imagens servidas pela API. */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { PlayerChips, useFileAudience, usePlayers } from '@/components/PlayerAccess';
import { ShortDate } from '@/components/ShortDate';
import { TypeLabel } from '@/components/TypeLabel';
import { filesApi } from '@/lib/api';
import { audienceLabel, audienceOf } from '@/lib/fileAccess';
import { IMPORTANCE_LABELS, linksOf } from '@/lib/fileLinks';
import type { CampaignFile } from '@/types';
import styles from './FileInspector.module.css';

const isImage = (mimeType: string | null, url: string) => mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(url);

/** Resumo do arquivo da linha escolhida, sem sair da tabela. */
export function FileInspector({ file, onChanged, onToggleFavorite }: { file: CampaignFile; onChanged: (patch: Partial<CampaignFile>) => void; onToggleFavorite: () => void }) {
  const [full, setFull] = useState<CampaignFile | null>(null);
  const players = usePlayers();
  const { audience, saving, change } = useFileAudience(file.id, audienceOf(file), (next) => onChanged(next === 'ALL'
    ? { playerVisibility: { isVisible: true }, restrictToGrants: false }
    : { playerVisibility: { isVisible: next.length > 0 }, restrictToGrants: true, grants: next.map((userId) => ({ userId, canView: true })) }));

  useEffect(() => {
    let current = true;
    setFull(null);
    // Andar rápido pela tabela não pode pedir um arquivo por linha.
    const timer = window.setTimeout(() => filesApi.get(file.id).then((loaded) => { if (current) setFull(loaded); }).catch(() => undefined), 160);
    return () => { current = false; window.clearTimeout(timer); };
  }, [file.id]);

  const base = `/campaigns/${file.campaignId}`;
  const image = full?.attachments?.find((attachment) => isImage(attachment.mimeType, attachment.url));
  const links = full ? linksOf(full) : [];
  const active = !file.isTrashed && !file.isArchived;

  return (
    <aside className={styles.inspector} aria-label={`Resumo de ${file.name}`}>
      {image && /* eslint-disable-next-line @next/next/no-img-element */ <img className={styles.image} src={image.url} alt={image.label ?? ''} />}
      <div className={styles.head}>
        <div className={styles.name}><h2>{file.name}</h2><button type="button" onClick={onToggleFavorite} aria-pressed={file.isFavorite} aria-label={file.isFavorite ? 'Tirar dos favoritos' : 'Favoritar'} title={file.isFavorite ? 'Tirar dos favoritos' : 'Favoritar'}><Star size={16} fill={file.isFavorite ? 'currentColor' : 'none'} /></button></div>
        {file.description && <p>{file.description}</p>}
        <div className={styles.actions}>
          <Link href={`${base}/arquivos/${file.id}` as never}>Abrir</Link>
          {active && <Link href={`${base}/investigacao?fileId=${file.id}` as never}>Ver no quadro</Link>}
        </div>
      </div>
      <dl className={styles.facts}>
        <dt>Tipo</dt><dd><TypeLabel type={file.type} /></dd>
        {active && <><dt>Acesso</dt><dd>{players.length ? <PlayerChips audience={audience} disabled={saving} onChange={(next) => void change(next)} /> : audienceLabel(audience)}</dd></>}
        {Boolean(file.tags?.length) && <><dt>Etiquetas</dt><dd>{file.tags!.map(({ tag }) => <span key={tag.id} className={styles.tag}>{tag.name}</span>)}</dd></>}
        <dt>Criado</dt><dd><ShortDate iso={file.createdAt} /></dd>
        <dt>Alterado</dt><dd><ShortDate iso={file.updatedAt} /></dd>
      </dl>
      <section className={styles.links} aria-busy={!full}>
        <h3>Ligações <span>{full ? links.length : ''}</span></h3>
        {full && links.length === 0 && <p>Nenhuma. Abra o arquivo para ligá-lo a outros.</p>}
        {links.map((link) => (
          <Link key={link.id} href={`${base}/arquivos/${link.file.id}` as never}>
            <span className={styles.linkText}><TypeLabel type={link.file.type}><b>{link.file.name}</b></TypeLabel><small>{link.text}</small></span>
            <em className={link.importance === 'CRITICAL' ? styles.critical : ''}>{IMPORTANCE_LABELS[link.importance]}</em>
          </Link>
        ))}
      </section>
    </aside>
  );
}
