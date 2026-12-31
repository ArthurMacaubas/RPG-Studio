'use client';
/* eslint-disable @next/next/no-img-element -- anexos podem ser URLs externas ou imagens servidas pela API. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Archive, Check, CloudOff, Copy, Eye, History, LoaderCircle, MoreHorizontal, Plus, RotateCcw, Star, StarOff, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { ContextMenu, type ContextMenuAction } from '@/components/ContextMenu';
import { Modal } from '@/components/Modal';
import { PlayerSwitches, useFileAudience } from '@/components/PlayerAccess';
import { ShortDate } from '@/components/ShortDate';
import { StatusItems } from '@/components/StatusBar';
import { TypeLabel } from '@/components/TypeLabel';
import { TagChip } from '@/components/TagChip';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { CharacterSheet } from '@/components/CharacterSheet';
import { ChecklistEditor } from '@/components/ChecklistEditor';
import { AttachmentsPanel } from '@/components/AttachmentsPanel';
import { RelationshipManager } from '@/components/RelationshipManager';
import { PageHeader } from '@/components/ui/PageHeader';
import { useShortcuts } from '@/hooks/useShortcuts';
import { audienceLabel, audienceOf } from '@/lib/fileAccess';
import { linksOf } from '@/lib/fileLinks';
import { plural } from '@/lib/plural';
import { parseSections, toggleSecretSection } from '@/lib/textSections';
import { libraryHref } from '@/lib/campaignNavigation';
import { filesApi, sheetPatch, tagsApi, campaignsApi } from '@/lib/api';
import { useTable } from '@/components/TableProvider';
import { useAction } from '@/hooks/useAction';
import { useAutosave } from '@/hooks/useAutosave';
import { PageSkeleton } from '@/components/PageSkeleton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import type { CampaignFile, Tag, SystemType, SheetData, ChecklistItem } from '@/types';
import { FILE_TYPE_LABELS } from '@/types';
import { FileText, sectionAnchor } from './FileText';
import styles from './page.module.css';

type FilePatch = Partial<Pick<CampaignFile, 'name'>> & { description?: string; content?: string };
// Cada parte da ficha espera na fila com nome próprio (“data.vitals”), para que só ela vá ao servidor.
type SheetPatch = Record<`data.${string}`, unknown>;

function splitPatch(patch: FilePatch & SheetPatch) {
  const entries = Object.entries(patch);
  return {
    fields: Object.fromEntries(entries.filter(([key]) => !key.startsWith('data.'))) as FilePatch,
    data: Object.fromEntries(entries.filter(([key]) => key.startsWith('data.')).map(([key, value]) => [key.slice(5), value]))
  };
}

export default function FileEditorPage() {
  const params = useParams<{ id: string; fileId: string }>();
  const router = useRouter();
  const campaignId = params?.id ?? '';
  const fileId = params?.fileId ?? '';

  const [file, setFile] = useState<CampaignFile | null>(null);
  const [campaignSystem, setCampaignSystem] = useState<SystemType | null>(null);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [name, setName] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [newComment, setNewComment] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<'links' | 'attachments' | 'history' | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const { audience, saving: savingAccess, change: changeAccess } = useFileAudience(fileId, file ? audienceOf(file) : []);
  const opened = useRef('');
  const run = useAction();
  const { saver, status: saveStatus } = useAutosave<FilePatch & SheetPatch>(async (patch) => {
    const { fields, data } = splitPatch(patch);
    await filesApi.update(fileId, { ...fields, ...(Object.keys(data).length ? { dataPatch: sheetPatch(data) } : {}) });
    setLastSavedAt(new Date());
  });

  // Tags, anexos e favoritos recarregam a ficha: o que ainda está sendo digitado vale mais que o banco.
  const load = useCallback(async () => {
    if (!campaignId || !fileId) return;
    try {
      await saver.flush();
      const [loaded, tags, campaign] = await Promise.all([filesApi.get(fileId), tagsApi.list(campaignId), campaignsApi.get(campaignId)]);
      const waiting = splitPatch(saver.pending() ?? {});
      const next = { ...loaded, ...waiting.fields, data: { ...loaded.data, ...waiting.data } };
      setFile(next);
      setName(next.name);
      setAllTags(tags);
      setCampaignSystem(campaign.system);
      setLastSavedAt(new Date(loaded.updatedAt));
      setLoadError(false);
      // Arquivo ainda em branco abre pronto para escrever.
      if (opened.current !== fileId) {
        opened.current = fileId;
        setEditing(!next.content && !next.description);
      }
    } catch {
      setLoadError(true);
    }
  }, [fileId, campaignId, saver]);

  useEffect(() => { void load(); }, [load]);

  // O jogador ou o combate mexeu na ficha aberta: traz só os dados, sem tocar no texto em edição.
  const sheetStamp = useTable().pulse?.sheetStamp;
  const isCharacter = file?.type === 'CHARACTER';
  useEffect(() => {
    if (!isCharacter || !sheetStamp) return;
    let current = true;
    filesApi.get(fileId).then((loaded) => { if (current && !saver.isDirty()) setFile((open) => open && { ...open, data: loaded.data }); }).catch(() => undefined);
    return () => { current = false; };
  }, [sheetStamp, isCharacter, fileId, saver]);

  useShortcuts({ e: () => setEditing(true), l: () => setDialog('links'), h: () => setDialog('history') });

  if (!file) {
    return loadError
      ? <EmptyState title="Não foi possível abrir este arquivo" description="Ele pode ter sido excluído, ou a conexão falhou." action={<Button variant="secondary" onClick={() => void load()}>Tentar de novo</Button>} />
      : <PageSkeleton />;
  }

  const fileTagIds = (file.tags ?? []).map((t) => t.tag.id);

  function edit(patch: FilePatch) {
    setFile((current) => (current ? { ...current, ...patch } : current));
    saver.queue(patch);
  }

  function editName(value: string) {
    setName(value);
    // O nome é obrigatório: enquanto o campo está vazio, vale o último nome.
    if (value.trim()) edit({ name: value });
  }

  async function change(work: () => Promise<unknown>, errorTitle: string, done?: string) {
    if (await run(work, errorTitle, done)) await load();
  }

  function toggleTag(tag: Tag) {
    const next = fileTagIds.includes(tag.id) ? fileTagIds.filter((id) => id !== tag.id) : [...fileTagIds, tag.id];
    return change(() => filesApi.setTags(fileId, next), 'Não foi possível alterar as tags');
  }

  function toggleFavorite() {
    return change(() => filesApi.setFavorite(fileId, !file!.isFavorite), 'Não foi possível alterar o favorito');
  }

  function handleArchiveToggle() {
    return file!.isArchived
      ? change(() => filesApi.restore(fileId), 'Não foi possível restaurar', 'Arquivo restaurado')
      : change(() => filesApi.archive(fileId), 'Não foi possível arquivar', 'Arquivo arquivado');
  }

  async function handleTrash() {
    await saver.flush();
    if (await run(() => filesApi.trash(fileId), 'Não foi possível excluir', 'Movido para a lixeira')) router.push(`/campaigns/${campaignId}/arquivos` as never);
  }

  function handleDuplicate() {
    return run(async () => {
      await saver.flush();
      const copy = await filesApi.duplicate(fileId);
      router.push(`/campaigns/${campaignId}/arquivos/${copy.id}` as never);
    }, 'Não foi possível duplicar', 'Cópia criada');
  }

  async function submitComment() {
    if (!newComment.trim()) return;
    await change(async () => {
      await filesApi.addComment(fileId, newComment.trim());
      setNewComment('');
    }, 'Não foi possível enviar o comentário');
  }

  function updateData(patch: Partial<SheetData> & { checklist?: ChecklistItem[] }) {
    setFile((current) => (current ? { ...current, data: { ...current.data, ...patch } } : current));
    saver.queue(Object.fromEntries(Object.entries(patch).map(([key, value]) => [`data.${key}`, value])));
  }

  const content = file.content ?? '';
  const sections = parseSections(content);
  const links = linksOf(file);
  const attachments = file.attachments ?? [];
  const sessions = file.sessionLinks ?? [];
  const words = content.split(/\s+/).filter(Boolean).length;
  const isPublished = audience === 'ALL' || audience.length > 0;
  const base = `/campaigns/${campaignId}`;
  const cover = attachments.find((attachment) => attachment.mimeType?.startsWith('image/'));

  const actions: ContextMenuAction[] = [
    { label: file.isFavorite ? 'Desfavoritar' : 'Favoritar', icon: file.isFavorite ? <StarOff size={14} /> : <Star size={14} />, onClick: () => void toggleFavorite() },
    { label: 'Duplicar', icon: <Copy size={14} />, onClick: () => void handleDuplicate() },
    { label: 'Histórico', icon: <History size={14} />, onClick: () => setDialog('history') },
    ...(isPublished ? [{ label: 'Ver como jogador', icon: <Eye size={14} />, onClick: () => router.push(`${base}/jogador?arquivo=${fileId}` as never) }] : []),
    { label: file.isArchived ? 'Restaurar' : 'Arquivar', icon: file.isArchived ? <RotateCcw size={14} /> : <Archive size={14} />, onClick: () => void handleArchiveToggle() },
    ...(file.isTrashed ? [] : [{ label: 'Mover para a lixeira', icon: <Trash2 size={14} />, danger: true, divider: true, onClick: () => void handleTrash() }])
  ];

  const saveState = (
    <span className={`${styles.saveStatus} ${saveStatus === 'error' ? styles.saveStatusError : ''}`} role="status" aria-live="polite">
      {saveStatus === 'saving' && <><LoaderCircle size={13} className={styles.saveSpinner} /> Salvando</>}
      {(saveStatus === 'saved' || saveStatus === 'idle') && <><Check size={13} /> Salvo{lastSavedAt ? ` às ${lastSavedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</>}
      {saveStatus === 'error' && <><CloudOff size={13} /> Não salvo <button type="button" className={styles.linkButton} onClick={() => void saver.flush()}>Tentar de novo</button></>}
    </span>
  );

  return (
    <div className={styles.page}>
      <PageHeader title={file.name} parent={{ label: 'Biblioteca', href: libraryHref(campaignId, file.type) }} actions={<>
        <Button className={styles.wide} variant="secondary" onClick={() => setDialog('history')}>Histórico</Button>
        {isPublished && <Button className={styles.wide} variant="secondary" onClick={() => router.push(`${base}/jogador?arquivo=${fileId}` as never)}>Ver como jogador</Button>}
        <Button variant="secondary" iconOnly icon={<MoreHorizontal size={16} />} aria-label="Mais ações" aria-haspopup="menu" onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); setMenu({ x: box.left, y: box.bottom + 4 }); }} />
        <Button variant={editing ? 'secondary' : 'primary'} aria-pressed={editing} onClick={() => setEditing((current) => !current)}>{editing ? 'Ler' : <>Editar <kbd>E</kbd></>}</Button>
      </>} />

      {file.isTrashed && (
        <div className={styles.trashNotice} role="status">
          <span>Este arquivo está na lixeira e não aparece na Biblioteca.</span>
          <Button size="sm" variant="secondary" icon={<RotateCcw size={13} />} onClick={() => void change(() => filesApi.restoreFromTrash(fileId), 'Não foi possível restaurar', 'Arquivo restaurado')}>Tirar da lixeira</Button>
        </div>
      )}

      <div className={styles.columns}>
        <nav className={styles.index} aria-label="Neste arquivo">
          <h2>Neste arquivo</h2>
          {editing || !sections.some((section) => section.title)
            ? <p>Comece uma linha com <kbd>##</kbd> para criar um título. Cada título vira uma parte que você pode esconder dos jogadores.</p>
            : sections.filter((section) => section.title).map((section) => <a key={section.line} href={`#${sectionAnchor(section.line)}`}>{section.title}</a>)}
          <h2>Anexos <button type="button" className={styles.linkButton} onClick={() => setDialog('attachments')}>{attachments.length ? 'Gerenciar' : 'Adicionar'}</button></h2>
          {cover && <a className={styles.cover} href={cover.url} target="_blank" rel="noreferrer"><img src={cover.url} alt={cover.label ?? 'Imagem anexada'} /></a>}
          {attachments.filter((attachment) => attachment !== cover).map((attachment) => <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer">{attachment.label || attachment.url}</a>)}
        </nav>

        <article className={styles.document}>
          {editing ? (
            <section className={styles.editor} aria-label="Texto da ficha">
              <div className={styles.meta}><TypeLabel type={file.type} />{saveState}</div>
              <label>Nome<input className={styles.nameInput} value={name} onChange={(event) => editName(event.target.value)} /></label>
              <label>Resumo<textarea value={file.description ?? ''} onChange={(event) => edit({ description: event.target.value })} placeholder="O que este arquivo é, em uma frase" rows={2} /></label>
              <label>Conteúdo<textarea className={styles.contentInput} value={content} onChange={(event) => edit({ content: event.target.value })} placeholder={'Escreva à vontade.\n\n## O que percebem\n\n## O que é verdade [só o mestre]'} /></label>
            </section>
          ) : (
            <>
              <div className={styles.meta}><TypeLabel type={file.type} />{saveState}</div>
              <p className={styles.title}>{file.name}</p>
              {file.description && <p className={styles.summary}>{file.description}</p>}
              <FileText sections={sections} audience={audience} linked={{ files: links.map((link) => link.file), href: (id) => `${base}/arquivos/${id}` }} onToggleSecret={(line) => edit({ content: toggleSecretSection(content, line) })} />
              {!content && <p className={styles.muted}>Sem texto ainda. <button type="button" className={styles.linkButton} onClick={() => setEditing(true)}>Escrever</button></p>}
            </>
          )}

          {(file.type === 'CHARACTER' || file.type === 'NPC' || file.type === 'THREAT') && campaignSystem && (
            <CharacterSheet
              campaignId={campaignId}
              system={campaignSystem}
              data={(file.data ?? {}) as SheetData}
              onChange={updateData}
              variant={file.type === 'THREAT' ? 'THREAT' : 'CHARACTER'}
            />
          )}

          {file.type === 'SESSION' && (
            <ChecklistEditor
              items={((file.data as { checklist?: ChecklistItem[] })?.checklist ?? []) as ChecklistItem[]}
              onChange={(checklist) => updateData({ checklist })}
            />
          )}
        </article>

        <aside className={styles.rail} aria-label="Informações da ficha">
          <section>
            <h2>Propriedades</h2>
            <dl className={styles.facts}>
              <dt>Tipo</dt><dd><TypeLabel type={file.type} /></dd>
              <dt>Etiquetas</dt>
              <dd>
                {(file.tags ?? []).map(({ tag }) => <TagChip key={tag.id} tag={tag} onRemove={() => toggleTag(tag)} />)}
                {(file.tags ?? []).length === 0 && <span className={styles.muted}>nenhuma</span>}
              </dd>
              {allTags.some((tag) => !fileTagIds.includes(tag.id)) && <><dt><span className="visually-hidden">Adicionar etiqueta</span></dt><dd>{allTags.filter((tag) => !fileTagIds.includes(tag.id)).map((tag) => <button key={tag.id} type="button" className={styles.tagOption} onClick={() => toggleTag(tag)}><Plus size={12} aria-hidden="true" />{tag.name}</button>)}</dd></>}
              <dt>Criado</dt><dd><ShortDate iso={file.createdAt} /></dd>
              <dt>Alterado</dt><dd><ShortDate iso={(lastSavedAt ?? new Date(file.updatedAt)).toISOString()} /></dd>
              <dt>Histórico</dt><dd><button type="button" className={styles.linkButton} onClick={() => setDialog('history')}>{plural(file.history?.length ?? 0, 'registro', 'registros')}</button></dd>
            </dl>
          </section>
          {!file.isTrashed && !file.isArchived && (
            <section>
              <h2>Acesso <span>{audienceLabel(audience)}</span></h2>
              <PlayerSwitches campaignId={campaignId} audience={audience} saving={savingAccess} onChange={(next) => void changeAccess(next)} />
            </section>
          )}
          <section>
            <h2>Ligações <button type="button" className={styles.linkButton} onClick={() => setDialog('links')}>{links.length ? `Gerenciar ${links.length}` : 'Ligar arquivo'}</button></h2>
            {links.slice(0, 12).map((link) => <Link key={link.id} className={styles.row} href={`${base}/arquivos/${link.file.id}` as never}><TypeLabel type={link.file.type}>{link.file.name}</TypeLabel><em>{link.text}</em></Link>)}
            {links.length === 0 && <p className={styles.muted}>Nenhuma ligação com outros arquivos.</p>}
          </section>
          <section>
            <h2>Usado em <span>{plural(sessions.length, 'sessão', 'sessões')}</span></h2>
            {sessions.map(({ session }) => <Link key={session.id} className={styles.row} href={`${base}/sessoes?plano=${session.id}` as never}><span>{session.name}</span><em>{session.status === 'COMPLETED' ? 'concluída' : 'planejada'}</em></Link>)}
          </section>
          <section>
            <h2>Comentários <span>{file.comments?.length || ''}</span></h2>
            <form className={styles.commentForm} onSubmit={(event) => { event.preventDefault(); void submitComment(); }}>
              <input placeholder="Escrever um comentário" aria-label="Comentário" value={newComment} onChange={(event) => setNewComment(event.target.value)} />
              <Button type="submit" variant="secondary" disabled={!newComment.trim()}>Enviar</Button>
            </form>
            {(file.comments ?? []).map((comment) => <div key={comment.id} className={styles.comment}><p>{comment.body}</p><ShortDate iso={comment.createdAt} /></div>)}
          </section>
        </aside>
      </div>

      <StatusItems><span>{plural(words, 'palavra', 'palavras')}</span><span>{plural(links.length, 'ligação', 'ligações')}</span><span><kbd>E</kbd> editar</span><span><kbd>L</kbd> ligar arquivo</span></StatusItems>

      {menu && <ContextMenu x={menu.x} y={menu.y} actions={actions} onClose={() => setMenu(null)} />}
      {dialog === 'links' && <Modal title={`Ligações de ${file.name}`} size="lg" onClose={() => { setDialog(null); void load(); }}><RelationshipManager campaignId={campaignId} fileId={fileId} /></Modal>}
      {dialog === 'attachments' && <Modal title="Imagens e anexos" onClose={() => setDialog(null)}><AttachmentsPanel fileId={fileId} attachments={attachments} onChanged={load} /></Modal>}
      {dialog === 'history' && <Modal title="Histórico" onClose={() => setDialog(null)}><HistoryTimeline entries={file.history ?? []} /></Modal>}
    </div>
  );
}
