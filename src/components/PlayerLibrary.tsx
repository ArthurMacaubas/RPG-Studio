'use client';
/* eslint-disable @next/next/no-img-element -- anexos podem ser URLs externas ou imagens servidas pela API. */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/Modal';
import { RichText } from '@/components/RichText';
import { TagChip } from '@/components/TagChip';
import { TypeLabel } from '@/components/TypeLabel';
import { FILE_TYPE_LABELS, type Attachment, type CampaignFile, type FileType, type SheetData } from '@/types';
import styles from './PlayerLibrary.module.css';

const isImage = (attachment: Attachment) => Boolean(attachment.mimeType?.startsWith('image/') || /^(?:data:image\/|.*\.(png|jpe?g|gif|webp|svg)(?:\?|$))/i.test(attachment.url));
const sheetOf = (file: Pick<CampaignFile, 'data'>) => (file.data ?? {}) as SheetData;

type ReadableFile = Pick<CampaignFile, 'id' | 'name' | 'type' | 'description' | 'content' | 'data' | 'tags' | 'attachments'>;

/** Leitura de um arquivo liberado. Só mostra o que o servidor mandou para o jogador. */
export function PlayerFileDialog({ file, onClose }: { file: ReadableFile; onClose: () => void }) {
  const images = file.attachments?.filter(isImage) ?? [];
  const others = file.attachments?.filter((attachment) => !isImage(attachment) && attachment.url !== '#') ?? [];
  const sheet = sheetOf(file);
  const facts = file.type === 'CHARACTER' ? ([['Jogador', sheet.playerName], ['Nível', sheet.level], ['Itens', sheet.inventory?.length], ['Habilidades', sheet.abilities?.length]] as const).filter(([, value]) => value) : [];
  return (
    <Modal title={file.name} description={file.description ?? undefined} size="lg" onClose={onClose}>
      <div className={styles.read}>
        <div className={styles.meta}><TypeLabel type={file.type} />{file.tags?.map(({ tag }) => <TagChip key={tag.id} tag={tag} />)}</div>
        {facts.length > 0 && <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {images.map((image) => <a key={image.id} href={image.url} target="_blank" rel="noreferrer"><img src={image.url} alt={image.label ?? file.name} /></a>)}
        {file.content?.trim() ? <RichText content={file.content} /> : images.length === 0 && <p className={styles.empty}>Este arquivo não tem texto.</p>}
        {others.length > 0 && <ul>{others.map((item) => <li key={item.id}><a href={item.url} target="_blank" rel="noreferrer">{item.label || 'Anexo'}</a></li>)}</ul>}
      </div>
    </Modal>
  );
}

/** Tudo o que o Mestre liberou, com busca e filtro por tipo. */
export function PlayerLibrary({ files, initialFileId, freshIds = [], onOpen }: { files: CampaignFile[]; initialFileId?: string; freshIds?: string[]; onOpen?: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<FileType | 'ALL'>('ALL');
  const [selected, setSelected] = useState<CampaignFile | null>(null);
  const opened = useRef(false);
  const types = useMemo(() => Array.from(new Set(files.map((file) => file.type))), [files]);
  const shown = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    const fresh = (file: CampaignFile) => Number(freshIds.includes(file.id));
    return files.filter((file) => {
      const sheet = sheetOf(file);
      const text = [file.name, file.description, file.content, sheet.concept, sheet.playerName, ...(file.tags ?? []).map(({ tag }) => tag.name)].join(' ').toLocaleLowerCase('pt-BR');
      return (type === 'ALL' || file.type === type) && text.includes(term);
    }).sort((a, b) => fresh(b) - fresh(a));
  }, [files, query, type, freshIds]);

  useEffect(() => {
    const file = initialFileId ? files.find((item) => item.id === initialFileId) : undefined;
    if (!file || opened.current) return;
    opened.current = true;
    setSelected(file);
    onOpen?.(file.id);
  }, [files, initialFileId, onOpen]);

  if (files.length === 0) return <p className={styles.empty}>O Mestre ainda não liberou nenhum arquivo.</p>;

  return (
    <section aria-label="Arquivos liberados">
      <div className={styles.filters}>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nome, etiqueta ou texto" aria-label="Buscar nos arquivos liberados" />
        <button type="button" aria-pressed={type === 'ALL'} onClick={() => setType('ALL')}>Todos {files.length}</button>
        {types.map((item) => <button type="button" key={item} aria-pressed={type === item} onClick={() => setType(item)}>{FILE_TYPE_LABELS[item]} {files.filter((file) => file.type === item).length}</button>)}
      </div>
      {shown.length === 0 && <p className={styles.empty}>Nada com esse filtro.</p>}
      <div className={styles.grid}>
        {shown.map((file) => {
          const image = file.attachments?.find(isImage);
          return (
            <button type="button" key={file.id} className={styles.card} onClick={() => { setSelected(file); onOpen?.(file.id); }}>
              {image && <img src={image.url} alt="" loading="lazy" />}
              <TypeLabel type={file.type} />
              <strong>{file.name}{freshIds.includes(file.id) && <em>Novo</em>}</strong>
              {file.description && <span>{file.description}</span>}
            </button>
          );
        })}
      </div>
      {selected && <PlayerFileDialog file={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}
