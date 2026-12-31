'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { membersApi, playerModeApi, type CampaignMemberItem } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { useToast } from '@/components/ui/ToastProvider';
import type { FileType, PlayerAccessPreviewData, PlayerModeConfigData, PlayerVisibilityRow } from '@/types';
import { FILE_TYPE_LABELS } from '@/types';
import { CampaignBriefingEditor } from '@/components/CampaignBriefingEditor';
import { PageSkeleton } from '@/components/PageSkeleton';
import { TypeLabel } from '@/components/TypeLabel';
import rows from '@/components/ui/Rows.module.css';
import { PageHeader } from '@/components/ui/PageHeader';
import { plural } from '@/lib/plural';
import styles from './page.module.css';

const publicationLabel = { PUBLIC: 'todos veem', GRANT: 'só escolhidos', PRIVATE: 'só você', ARCHIVED: 'arquivado', UNAVAILABLE: 'indisponível' } as const;

export default function PlayerModePage({ params }: { params: { id: string } }) {
  const campaignId = params?.id ?? '';
  const [config, setConfig] = useState<PlayerModeConfigData | null>(null);
  const [files, setFiles] = useState<PlayerVisibilityRow[]>([]);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<FileType | 'ALL'>('ALL');
  const [onlyVisible, setOnlyVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [members, setMembers] = useState<CampaignMemberItem[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [preview, setPreview] = useState<PlayerAccessPreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async () => {
    try {
      const [data, campaignMembers] = await Promise.all([playerModeApi.get(campaignId), membersApi.list(campaignId)]);
      setConfig(data.config);
      setFiles(data.files);
      setMembers(campaignMembers);
      setSelectedMemberId((current) => current && campaignMembers.some((member) => member.userId === current) ? current : campaignMembers[0]?.userId ?? '');
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível carregar a área do jogador', message: error instanceof Error ? error.message : 'Tente novamente.' });
    }
  }, [campaignId, toast]);

  useEffect(() => { void load(); }, [load]);

  const visibleCount = files.filter((file) => file.state === 'PUBLIC' || file.state === 'GRANT').length;
  const types = useMemo(() => Array.from(new Set(files.map((file) => file.type))), [files]);
  const filteredFiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return files.filter((file) => (!normalized || file.name.toLowerCase().includes(normalized)) && (typeFilter === 'ALL' || file.type === typeFilter) && (!onlyVisible || file.isVisible));
  }, [files, onlyVisible, query, typeFilter]);

  async function toggleEnabled() {
    if (!config) return;
    try {
      const updated = await playerModeApi.setEnabled(campaignId, !config.isEnabled);
      setConfig(updated);
      toast({ tone: updated.isEnabled ? 'success' : 'info', title: updated.isEnabled ? 'Área do jogador aberta' : 'Área do jogador fechada', message: updated.isEnabled ? 'O link já pode ser compartilhado.' : 'O conteúdo deixou de estar acessível.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível alterar a publicação', message: error instanceof Error ? error.message : 'Tente novamente.' });
    }
  }

  /** O selo de cada arquivo é calculado no servidor. */
  async function refreshFiles() {
    const data = await playerModeApi.get(campaignId).catch(() => null);
    if (data) setFiles(data.files);
  }

  async function toggleFile(fileId: string, isVisible: boolean) {
    const previous = files;
    setFiles((current) => current.map((file) => file.id === fileId ? { ...file, isVisible } : file));
    try {
      await playerModeApi.setFileVisibility(fileId, isVisible);
      await refreshFiles();
      toast({ tone: 'success', title: isVisible ? 'Arquivo publicado' : 'Arquivo ocultado', message: isVisible ? 'Os jogadores com acesso já podem ver.' : 'Os jogadores não veem mais este arquivo.' });
    } catch (error) {
      setFiles(previous);
      toast({ tone: 'error', title: 'Falha ao atualizar visibilidade', message: error instanceof Error ? error.message : 'A alteração foi desfeita.' });
    }
  }

  async function setMany(visible: boolean) {
    const targetIds = filteredFiles.filter((file) => file.state !== 'ARCHIVED' && file.state !== 'UNAVAILABLE' && file.isVisible !== visible).map((file) => file.id);
    if (targetIds.length === 0) return;
    const previous = files;
    setFiles((current) => current.map((file) => targetIds.includes(file.id) ? { ...file, isVisible: visible } : file));
    try {
      await playerModeApi.setFilesVisibility(campaignId, targetIds, visible);
      await refreshFiles();
      toast({ tone: 'success', title: visible ? 'Conteúdo publicado' : 'Conteúdo ocultado', message: `${plural(targetIds.length, 'arquivo atualizado', 'arquivos atualizados')}.` });
    } catch (error) {
      setFiles(previous);
      await refreshFiles();
      toast({ tone: 'error', title: 'Os arquivos não foram atualizados', message: error instanceof Error ? error.message : 'Confira a lista e tente novamente.' });
    }
  }

  async function copyLink() {
    if (!config?.shareSlug) return;
    const url = `${window.location.origin}/jogador/${config.shareSlug}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    toast({ tone: 'success', title: 'Link copiado', message: 'Envie o endereço aos jogadores.' });
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function loadMemberPreview() {
    if (!selectedMemberId) return;
    setPreviewLoading(true);
    try {
      setPreview(await playerModeApi.previewMember(campaignId, selectedMemberId));
    } catch (error) {
      setPreview(null);
      toast({ tone: 'error', title: 'Prévia indisponível', message: error instanceof Error ? error.message : 'Tente novamente.' });
    } finally {
      setPreviewLoading(false);
    }
  }

  if (!config) return <PageSkeleton />;

  const link = typeof window === 'undefined' || !config.shareSlug ? '' : `${window.location.origin}/jogador/${config.shareSlug}`;
  return (
    <div>
      <PageHeader title="O que os jogadores veem" />
      <div className={styles.columns}>
        <Panel title="Arquivos liberados" action={<span>{visibleCount} de {files.length}</span>}>
          <div className={rows.head}>
            <input type="search" className={rows.input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome" aria-label="Buscar arquivos para publicar" />
            <select className={rows.input} value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as FileType | 'ALL')} aria-label="Filtrar por tipo"><option value="ALL">Todos os tipos</option>{types.map((type) => <option key={type} value={type}>{FILE_TYPE_LABELS[type]}</option>)}</select>
            <label className={styles.check}><input type="checkbox" checked={onlyVisible} onChange={(event) => setOnlyVisible(event.target.checked)} /> Só os liberados</label>
          </div>
          {filteredFiles.length === 0 && <p className={styles.none}>{files.length === 0 ? 'Crie arquivos na Biblioteca e eles aparecem aqui.' : 'Nada com esse filtro.'}</p>}
          <ul className={rows.rows}>
            {filteredFiles.map((file) => {
              const unavailable = file.state === 'ARCHIVED' || file.state === 'UNAVAILABLE';
              return (
                <li key={file.id} className={rows.row}>
                  <input type="checkbox" id={`publish-${file.id}`} checked={file.isVisible} disabled={unavailable} onChange={(event) => void toggleFile(file.id, event.target.checked)} />
                  <label className={`${rows.main} ${styles.name}`} htmlFor={`publish-${file.id}`}><strong>{file.name}</strong></label>
                  <span className={styles.type}><TypeLabel type={file.type} /></span>
                  <span className={styles[file.state.toLowerCase()]}>{publicationLabel[file.state]}</span>
                  <Link href={`/campaigns/${campaignId}/arquivos/${file.id}`} className={rows.icon} aria-label={`Abrir ${file.name}`}><ExternalLink size={14} /></Link>
                </li>
              );
            })}
          </ul>
          <div className={rows.foot}>
            <span className={styles.count}>{plural(filteredFiles.length, 'arquivo na lista', 'arquivos na lista')}</span>
            <Button variant="secondary" size="sm" onClick={() => void setMany(true)}>Liberar todos da lista</Button>
            <Button variant="ghost" size="sm" onClick={() => void setMany(false)}>Ocultar todos da lista</Button>
          </div>
        </Panel>

        <div className={styles.side}>
          <Panel title="Área do jogador" action={<label className={styles.check}>{config.isEnabled ? 'Aberta' : 'Fechada'} <input type="checkbox" role="switch" className={styles.switch} checked={config.isEnabled} onChange={() => void toggleEnabled()} aria-label="Área do jogador aberta" /></label>}>
            {config.isEnabled && config.shareSlug ? (
              <>
                <label className={styles.muted} htmlFor="share-link">Link público, para quem não tem conta</label>
                <div className={styles.share}><input id="share-link" className={rows.input} readOnly value={link} /><Button variant="secondary" size="sm" onClick={() => void copyLink()}>{copied ? 'Copiado' : 'Copiar'}</Button><Link href={`/jogador/${config.shareSlug}`} target="_blank">Abrir</Link></div>
              </>
            ) : <p className={styles.muted}>Fechada, nenhum jogador vê nada. Abra para liberar os arquivos marcados e gerar o link.</p>}
          </Panel>

          <CampaignBriefingEditor campaignId={campaignId} />

          <Panel title="Conferir o acesso de um jogador">
            {members.length === 0 ? <p className={styles.muted}>Ainda não há jogadores. <Link href={`/campaigns/${campaignId}/convites` as never}>Convidar</Link></p> : (
              <>
                <div className={rows.head}>
                  <select className={`${rows.input} ${styles.grow}`} value={selectedMemberId} onChange={(event) => { setSelectedMemberId(event.target.value); setPreview(null); }} aria-label="Jogador">{members.map((member) => <option key={member.userId} value={member.userId}>{member.user.name} ({member.user.email})</option>)}</select>
                  <Button variant="secondary" size="sm" onClick={() => void loadMemberPreview()} disabled={!selectedMemberId || previewLoading}>{previewLoading ? 'Conferindo' : 'Conferir'}</Button>
                </div>
                {!preview ? <p className={styles.muted}>Mostra exatamente o que essa pessoa recebe, incluindo o que você liberou só para ela.</p> : (
                  <>
                    <p className={styles.summary}>{preview.modeEnabled ? `${preview.member.name} vê ${plural(preview.publishedCount, 'arquivo', 'arquivos')}, ${preview.grantCount} só para essa pessoa.` : 'A área do jogador está fechada, então ninguém vê nada.'}</p>
                    <ul className={rows.rows}>{preview.files.map((file) => <li key={file.id} className={rows.row}><span className={rows.main}><strong>{file.name}</strong>{file.tags.length > 0 && <small>{file.tags.map((tag) => tag.name).join(', ')}</small>}</span><TypeLabel type={file.type} />{file.access === 'GRANT' && <span className={styles.grant}>só para essa pessoa</span>}</li>)}</ul>
                  </>
                )}
              </>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
