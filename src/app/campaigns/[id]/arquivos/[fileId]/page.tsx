'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Star,
  Archive,
  RotateCcw,
  Trash2,
  Copy,
  Plus,
  X,
  Check,
  CloudOff,
  LoaderCircle
} from 'lucide-react';
import { FileTypeIcon } from '@/components/fileTypeIcon';
import { TagChip } from '@/components/TagChip';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { Breadcrumb } from '@/components/Breadcrumb';
import { CharacterSheet } from '@/components/CharacterSheet';
import { ChecklistEditor } from '@/components/ChecklistEditor';
import { AttachmentsPanel } from '@/components/AttachmentsPanel';
import { FileAccessPanel } from '@/components/FileAccessPanel';
import { RelationshipManager } from '@/components/RelationshipManager';
import { Tabs } from '@/components/ui/Tabs';
import { libraryHref } from '@/lib/campaignNavigation';
import { filesApi, tagsApi, campaignsApi } from '@/lib/api';
import { useAction } from '@/hooks/useAction';
import { useAutosave } from '@/hooks/useAutosave';
import { PageSkeleton } from '@/components/PageSkeleton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import type { CampaignFile, Tag, SystemType, SheetData, ChecklistItem } from '@/types';
import { FILE_TYPE_LABELS } from '@/types';
import styles from './page.module.css';

type FilePatch = Partial<Pick<CampaignFile, 'name' | 'data'>> & { description?: string; content?: string };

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
  const run = useAction();
  const { saver, status: saveStatus } = useAutosave<FilePatch>(async (patch) => {
    await filesApi.update(fileId, patch);
    setLastSavedAt(new Date());
  });

  // Tags, anexos e favoritos recarregam a ficha: o que ainda está sendo digitado vale mais que o banco.
  const load = useCallback(async () => {
    if (!campaignId || !fileId) return;
    try {
      await saver.flush();
      const [loaded, tags, campaign] = await Promise.all([filesApi.get(fileId), tagsApi.list(campaignId), campaignsApi.get(campaignId)]);
      const next = { ...loaded, ...saver.pending() };
      setFile(next);
      setName(next.name);
      setAllTags(tags);
      setCampaignSystem(campaign.system);
      setLastSavedAt(new Date(loaded.updatedAt));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [fileId, campaignId, saver]);

  useEffect(() => { void load(); }, [load]);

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

  function updateSheetData(next: SheetData) {
    edit({ data: { ...(file!.data as Record<string, unknown>), ...next } });
  }

  function updateChecklist(items: ChecklistItem[]) {
    edit({ data: { ...(file!.data as Record<string, unknown>), checklist: items } });
  }

  return (
    <div className={styles.page}>
      <Breadcrumb
        items={[
          { label: 'Biblioteca', href: `/campaigns/${campaignId}/arquivos` },
          { label: FILE_TYPE_LABELS[file.type], href: libraryHref(campaignId, file.type) },
          { label: file.name }
        ]}
      />

      {file.isTrashed && (
        <div className={styles.trashNotice} role="status">
          <span>Este arquivo está na lixeira e não aparece na Biblioteca.</span>
          <Button size="sm" variant="secondary" icon={<RotateCcw size={13} />} onClick={() => void change(() => filesApi.restoreFromTrash(fileId), 'Não foi possível restaurar', 'Arquivo restaurado')}>Tirar da lixeira</Button>
        </div>
      )}

      <h1 className="visually-hidden">{file.name}</h1>
      <div className={styles.headerRow}>
        <div className={styles.titleRow}>
          <span className={styles.typeBadge}>
            <FileTypeIcon type={file.type} size={12} />
            {FILE_TYPE_LABELS[file.type]}
          </span>
          <span className={`${styles.saveStatus} ${saveStatus === 'error' ? styles.saveStatusError : ''}`} role="status" aria-live="polite">
            {saveStatus === 'saving' && <><LoaderCircle size={12} className={styles.saveSpinner} /> Salvando alterações...</>}
            {(saveStatus === 'saved' || saveStatus === 'idle') && <><Check size={12} /> Salvo{lastSavedAt ? ` às ${lastSavedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</>}
            {saveStatus === 'error' && <><CloudOff size={12} /> Não salvo <button type="button" className={styles.retryButton} onClick={() => void saver.flush()}>Tentar de novo</button></>}
          </span>
        </div>
        <div className={styles.toolbar}>
          <button
            className={`${styles.toolbarButton} ${file.isFavorite ? styles.toolbarButtonActive : ''}`}
            onClick={toggleFavorite}
          >
            {file.isFavorite ? <Star size={13} fill="currentColor" /> : <Star size={13} />}
            {file.isFavorite ? 'Favorito' : 'Favoritar'}
          </button>
          <button className={styles.toolbarButton} onClick={handleDuplicate}>
            <Copy size={13} />
            Duplicar
          </button>
          <button className={styles.toolbarButton} onClick={handleArchiveToggle}>
            {file.isArchived ? <RotateCcw size={13} /> : <Archive size={13} />}
            {file.isArchived ? 'Restaurar' : 'Arquivar'}
          </button>
          {!file.isTrashed && (
            <button className={`${styles.toolbarButton} ${styles.toolbarButtonDanger}`} onClick={handleTrash}>
              <Trash2 size={13} />
              Mover para a lixeira
            </button>
          )}
        </div>
      </div>

      <div className={styles.grid}>
        <div className={styles.editorColumn}>
          <section className={styles.editorSurface} aria-label="Texto da ficha">
            <div className={styles.fieldLabel}>Nome</div>
            <input className={styles.nameInput} value={name} onChange={(e) => editName(e.target.value)} aria-label="Nome" />
            <div className={styles.fieldLabel}>Resumo</div>
            <textarea
              className={styles.descriptionInput}
              value={file.description ?? ''}
              onChange={(e) => edit({ description: e.target.value })}
              placeholder="Descrição curta..."
              rows={2}
              aria-label="Resumo"
            />
            <div className={styles.contentLabel}>Conteúdo</div>
            <textarea
              className={styles.contentInput}
              value={file.content ?? ''}
              onChange={(e) => edit({ content: e.target.value })}
              placeholder="Anotações, texto completo, ficha, o que for necessário para este arquivo..."
              aria-label="Conteúdo"
            />
          </section>

          {(file.type === 'CHARACTER' || file.type === 'NPC' || file.type === 'THREAT') && campaignSystem && (
            <CharacterSheet
              campaignId={campaignId}
              system={campaignSystem}
              data={(file.data ?? {}) as SheetData}
              onChange={updateSheetData}
              variant={file.type === 'THREAT' ? 'THREAT' : 'CHARACTER'}
            />
          )}

          {file.type === 'SESSION' && (
            <ChecklistEditor
              items={((file.data as { checklist?: ChecklistItem[] })?.checklist ?? []) as ChecklistItem[]}
              onChange={updateChecklist}
            />
          )}
        </div>

        <aside className={styles.sideRail} aria-label="Informações da ficha">
          <Tabs
            label="Informações da ficha"
            tabs={[
              {
                id: 'details',
                label: 'Detalhes',
                content: (
                  <>
                    <div className={styles.panel}>
                      <div className={styles.panelTitle}>Tags</div>
                      <div className={styles.tagWrap}>
                        {(file.tags ?? []).map(({ tag }) => (
                          <TagChip key={tag.id} tag={tag} onRemove={() => toggleTag(tag)} />
                        ))}
                        {(file.tags ?? []).length === 0 && <span className={styles.emptyHint}>Nenhuma tag ainda</span>}
                      </div>
                      <div className={styles.tagWrap}>
                        {allTags
                          .filter((t) => !fileTagIds.includes(t.id))
                          .map((tag) => (
                            <button key={tag.id} className={styles.tagOption} onClick={() => toggleTag(tag)}>
                              <Plus size={10} style={{ marginRight: 3, verticalAlign: -1 }} />
                              {tag.name}
                            </button>
                          ))}
                      </div>
                    </div>
                    {!file.isTrashed && <FileAccessPanel fileId={fileId} />}
                    <AttachmentsPanel fileId={fileId} attachments={file.attachments ?? []} onChanged={load} />
                  </>
                )
              },
              {
                id: 'relations',
                label: 'Relações',
                content: (
                  <>
                    <RelationshipManager campaignId={campaignId} fileId={fileId} />
                  </>
                )
              },
              {
                id: 'activity',
                label: 'Atividade',
                content: (
                  <>
                    <div className={styles.panel}>
                      <div className={styles.panelTitle}>Comentários</div>
                      <div className={styles.commentForm}>
                        <input
                          className={styles.commentInput}
                          placeholder="Escrever um comentário..."
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && submitComment()}
                        />
                        <button className={styles.addButton} onClick={submitComment} disabled={!newComment.trim()}>
                          Enviar
                        </button>
                      </div>
                      {(file.comments ?? []).length === 0 ? (
                        <span className={styles.emptyHint}>Nenhum comentário ainda</span>
                      ) : (
                        (file.comments ?? []).map((c) => (
                          <div key={c.id} className={styles.commentRow}>
                            {c.body}
                            <div className={styles.commentMeta}>{new Date(c.createdAt).toLocaleString('pt-BR')}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className={styles.panel}>
                      <div className={styles.panelTitle}>Histórico</div>
                      <HistoryTimeline entries={file.history ?? []} />
                    </div>
                  </>
                )
              }
            ]}
          />
        </aside>
      </div>
    </div>
  );
}
