'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Archive, ChevronDown, Copy, MoreHorizontal, RotateCcw, Search, Star, StarOff, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { FileCard } from './FileCard';
import { FileInspector } from './FileInspector';
import { usePlayers } from './PlayerAccess';
import { ShortDate } from './ShortDate';
import { StatusItems } from './StatusBar';
import { TypeLabel } from './TypeLabel';
import { NewFileModal } from './NewFileModal';
import { ContextMenu, type ContextMenuAction } from './ContextMenu';
import { filesApi, tagsApi } from '@/lib/api';
import { useDebounce } from '@/hooks/useDebounce';
import { useOutsideClick } from '@/hooks/useOutsideClick';
import { useSelection } from '@/hooks/useSelection';
import { useShortcuts } from '@/hooks/useShortcuts';
import { audienceOf } from '@/lib/fileAccess';
import { linkCount, sortFiles, type ColumnSort, type SortColumn } from '@/lib/fileSort';
import type { CampaignFile, ExplorerScope, FileType, Tag, ViewMode } from '@/types';
import { FILE_TYPE_LABELS } from '@/types';
import { LIBRARY_TYPES, OTHER_LIBRARY_TYPES, libraryHref, parseLibraryType } from '@/lib/campaignNavigation';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { plural } from '@/lib/plural';
import { useAction } from '@/hooks/useAction';
import styles from './FileExplorer.module.css';

interface FileExplorerProps {
  campaignId: string;
  scope: ExplorerScope;
  fixedType?: FileType;
  title: string;
}

const SORT_LABELS: Record<SortColumn, string> = { name: 'Nome', type: 'Tipo', links: 'Ligações', sessions: 'Sessões', updatedAt: 'Alterado', createdAt: 'Criado' };

type AccessFilter = '' | 'ALL' | 'SOME' | 'NONE';

/** O mesmo limite do CSS que esconde o resumo lateral. */
const WITHOUT_INSPECTOR = '(max-width: 1100px)';
const VIEW_KEY = 'rpg-studio:biblioteca:visualizacao';

const BULK_DONE = { archive: 'Arquivos arquivados', restore: 'Arquivos restaurados', trash: 'Movidos para a lixeira', restoreFromTrash: 'Arquivos restaurados', permanentDelete: 'Arquivos excluídos' } as const;

export function FileExplorer({ campaignId, scope, fixedType, title }: FileExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeType = fixedType ?? parseLibraryType(searchParams?.get('tipo'));
  const latestLoad = useRef(0);
  const run = useAction();
  const confirm = useConfirm();
  const [loadError, setLoadError] = useState(false);
  const [loadedFiles, setFiles] = useState<CampaignFile[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [activeTagIds, setActiveTagIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [sort, setSort] = useState<ColumnSort>({ column: 'updatedAt', descending: true });
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [accessFilter, setAccessFilter] = useState<AccessFilter>(searchParams?.get('acesso') === 'mestre' ? 'NONE' : '');
  const [onlyUnlinked, setOnlyUnlinked] = useState(searchParams?.get('ligacao') === 'nenhuma');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const tagsRef = useRef<HTMLDetailsElement>(null);
  useOutsideClick(tagsRef, () => tagsRef.current?.removeAttribute('open'));
  const tableRef = useRef<HTMLTableElement>(null);
  const hasPlayers = usePlayers().length > 0;
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const wantsNew = searchParams?.get('novo') === '1';

  useEffect(() => {
    if (!wantsNew) return;
    setShowNewModal(true);
    // Sem o parâmetro, recarregar ou voltar não reabre a janela.
    router.replace(libraryHref(campaignId, activeType) as never);
  }, [wantsNew, router, campaignId, activeType]);

  const [menu, setMenu] = useState<{ x: number; y: number; file: CampaignFile } | null>(null);

  const unlinkedCount = useMemo(() => loadedFiles.filter((file) => linkCount(file) === 0).length, [loadedFiles]);
  const files = useMemo(() => sortFiles(loadedFiles.filter((file) => {
    if (onlyUnlinked && linkCount(file) > 0) return false;
    if (!accessFilter) return true;
    const audience = audienceOf(file);
    return accessFilter === (audience === 'ALL' ? 'ALL' : audience.length ? 'SOME' : 'NONE');
  }), sort), [accessFilter, loadedFiles, onlyUnlinked, sort]);
  const currentFile = files.find((file) => file.id === currentId) ?? files[0] ?? null;

  const { selected, toggle, selectAll, clear, count } = useSelection();
  const allSelected = files.length > 0 && files.every((file) => selected.has(file.id));

  const load = useCallback(async () => {
    const current = ++latestLoad.current;
    setLoading(true);
    try {
      const [fileResults, tagResults] = await Promise.all([
        filesApi.list(campaignId, {
          scope,
          type: activeType,
          search: debouncedSearch || undefined,
          tagIds: activeTagIds.length ? activeTagIds : undefined
        }),
        tagsApi.list(campaignId)
      ]);
      // Uma resposta antiga não pode substituir o filtro escolhido depois dela.
      if (current !== latestLoad.current) return;
      setFiles(fileResults);
      setTags(tagResults);
      setLoadError(false);
    } catch {
      if (current === latestLoad.current) setLoadError(true);
    } finally {
      if (current === latestLoad.current) setLoading(false);
    }
  }, [campaignId, scope, activeType, debouncedSearch, activeTagIds]);

  useEffect(() => {
    load();
  }, [load]);

  // Um item que saiu do filtro não pode continuar selecionado sem aparecer: a ação em lote o levaria junto.
  useEffect(() => { clear(); }, [clear, activeType, debouncedSearch, activeTagIds, accessFilter, onlyUnlinked, scope]);

  useEffect(() => {
    try { if (localStorage.getItem(VIEW_KEY) === 'grid') setViewMode('grid'); } catch { /* Sem armazenamento, fica a tabela. */ }
  }, []);

  function changeView(mode: ViewMode) {
    setViewMode(mode);
    try { localStorage.setItem(VIEW_KEY, mode); } catch { /* A escolha vale só nesta visita. */ }
  }

  function selectType(type?: FileType) {
    window.history.replaceState(null, '', type ? `${pathname}?tipo=${type}` : pathname);
  }

  function openFile(file: CampaignFile) {
    router.push(`/campaigns/${campaignId}/arquivos/${file.id}` as never);
  }

  async function toggleFavorite(file: CampaignFile) {
    const saved = await run(() => filesApi.setFavorite(file.id, !file.isFavorite), 'Não foi possível alterar o favorito');
    if (saved) setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, isFavorite: !f.isFavorite } : f)));
  }

  async function runBulk(action: 'archive' | 'restore' | 'trash' | 'restoreFromTrash' | 'permanentDelete') {
    if (action === 'permanentDelete' && !(await confirmDelete(count === 1 ? '1 arquivo' : `${count} arquivos`))) return;
    const done = await run(() => filesApi.bulk(Array.from(selected), action), 'Não foi possível concluir a ação', BULK_DONE[action]);
    if (done) clear();
    void load();
  }

  function confirmDelete(what: string) {
    return confirm({ title: 'Excluir para sempre?', message: `Vamos apagar ${what}, com anexos, comentários e conexões. Não dá para desfazer.`, confirmLabel: 'Excluir para sempre' });
  }

  async function change(work: () => Promise<unknown>, done: string) {
    await run(work, 'Não foi possível concluir a ação', done);
    void load();
  }

  function contextActionsFor(file: CampaignFile): ContextMenuAction[] {
    if (scope === 'trash') {
      return [
        { label: 'Restaurar', icon: <RotateCcw size={14} />, onClick: () => change(() => filesApi.restoreFromTrash(file.id), 'Arquivo restaurado') },
        {
          label: 'Excluir permanentemente',
          icon: <Trash2 size={14} />,
          danger: true,
          divider: true,
          onClick: async () => { if (await confirmDelete(`“${file.name}”`)) await change(() => filesApi.permanentDelete(file.id), 'Arquivo excluído'); }
        }
      ];
    }
    if (scope === 'archived') {
      return [
        { label: 'Restaurar', icon: <RotateCcw size={14} />, onClick: () => change(() => filesApi.restore(file.id), 'Arquivo restaurado') },
        {
          label: 'Mover para lixeira',
          icon: <Trash2 size={14} />,
          danger: true,
          divider: true,
          onClick: () => change(() => filesApi.trash(file.id), 'Movido para a lixeira')
        }
      ];
    }
    return [
      {
        label: file.isFavorite ? 'Desfavoritar' : 'Favoritar',
        icon: file.isFavorite ? <StarOff size={14} /> : <Star size={14} />,
        onClick: () => toggleFavorite(file)
      },
      { label: 'Duplicar', icon: <Copy size={14} />, onClick: () => change(() => filesApi.duplicate(file.id), 'Cópia criada') },
      { label: 'Arquivar', icon: <Archive size={14} />, onClick: () => change(() => filesApi.archive(file.id), 'Arquivo arquivado') },
      {
        label: 'Mover para lixeira',
        icon: <Trash2 size={14} />,
        danger: true,
        divider: true,
        onClick: () => change(() => filesApi.trash(file.id), 'Movido para a lixeira')
      }
    ];
  }

  const emptyCopy = useMemo(() => {
    if (activeType && scope !== 'active') return { title: 'Nenhum resultado', body: 'Escolha “Todos” para ver os outros tipos.' };
    if (scope === 'trash') return { title: 'Lixeira vazia', body: 'Itens excluídos aparecem aqui até serem removidos definitivamente.' };
    if (scope === 'archived') return { title: 'Nada arquivado', body: 'Arquive itens pelo menu de ações para tirá-los da visualização principal.' };
    if (debouncedSearch || activeTagIds.length || accessFilter || onlyUnlinked) return { title: 'Nenhum resultado', body: 'Ajuste a busca ou os filtros.' };
    return {
      title: activeType ? `Nada em ${FILE_TYPE_LABELS[activeType]} ainda` : 'Nenhum arquivo ainda',
      body: 'Crie o primeiro pelo botão acima.'
    };
  }, [scope, debouncedSearch, activeTagIds, activeType, accessFilter, onlyUnlinked]);

  function patchFile(id: string, patch: Partial<CampaignFile>) {
    setFiles((current) => current.map((file) => file.id === id ? { ...file, ...patch } : file));
  }

  function sortBy(column: SortColumn) {
    // Números e datas começam do maior; textos, de A a Z.
    setSort((current) => ({ column, descending: current.column === column ? !current.descending : !['name', 'type'].includes(column) }));
  }

  function step(direction: 1 | -1) {
    if (viewMode !== 'list' || !files.length) return;
    const index = files.findIndex((file) => file.id === currentFile?.id);
    const next = files[Math.min(files.length - 1, Math.max(0, index + direction))]!;
    setCurrentId(next.id);
    tableRef.current?.querySelector(`[data-id="${next.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  /** Com o resumo ao lado, a linha só escolhe; sem espaço para ele, abre o arquivo. */
  function chooseRow(file: CampaignFile) {
    if (window.matchMedia(WITHOUT_INSPECTOR).matches) openFile(file);
    else setCurrentId(file.id);
  }

  const openCurrent = () => { if (viewMode === 'list' && currentFile) openFile(currentFile); };
  useShortcuts({ arrowdown: () => step(1), arrowup: () => step(-1), enter: openCurrent, e: openCurrent });

  const headerCell = (column: SortColumn, className = '') => (
    <th scope="col" className={className} aria-sort={sort.column === column ? (sort.descending ? 'descending' : 'ascending') : undefined}>
      <button type="button" onClick={() => sortBy(column)}>{SORT_LABELS[column]}{sort.column === column && <ChevronDown size={13} aria-hidden="true" style={sort.descending ? undefined : { transform: 'rotate(180deg)' }} />}</button>
    </th>
  );

  return (
    <div className={styles.page}>
      <PageHeader title={title} actions={scope === 'active' && <>
        {!fixedType && <Button className={styles.wide} variant="secondary" onClick={() => router.push(`/campaigns/${campaignId}/importar-exportar` as never)}>Importar</Button>}
        <Button onClick={() => setShowNewModal(true)}>{fixedType ? 'Novo mapa' : 'Novo'} <kbd>N</kbd></Button>
      </>} />

      <div className={styles.filters}>
        <div className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input placeholder="Nome ou texto" value={search} aria-label="Buscar arquivos" onChange={(event) => setSearch(event.target.value)} />
        </div>
        {!fixedType && (
          <select aria-label="Tipo" data-on={Boolean(activeType)} value={activeType ?? ''} onChange={(event) => selectType(parseLibraryType(event.target.value))}>
            <option value="">Tipo: todos</option>
            {[...LIBRARY_TYPES, ...OTHER_LIBRARY_TYPES].map(({ type, label }) => <option key={type} value={type}>{label}</option>)}
          </select>
        )}
        {tags.length > 0 && (
          <details className={styles.tags} ref={tagsRef}>
            <summary data-on={activeTagIds.length > 0}>{activeTagIds.length === 0 ? 'Etiqueta: qualquer' : activeTagIds.length === 1 ? tags.find((tag) => tag.id === activeTagIds[0])?.name ?? '1 etiqueta' : `${activeTagIds.length} etiquetas`}<ChevronDown size={14} aria-hidden="true" /></summary>
            <div>{tags.map((tag) => <label key={tag.id}><input type="checkbox" checked={activeTagIds.includes(tag.id)} onChange={() => setActiveTagIds((prev) => prev.includes(tag.id) ? prev.filter((id) => id !== tag.id) : [...prev, tag.id])} />{tag.name}</label>)}</div>
          </details>
        )}
        {scope === 'active' && (
          <select aria-label="Acesso" data-on={Boolean(accessFilter)} value={accessFilter} onChange={(event) => setAccessFilter(event.target.value as AccessFilter)}>
            <option value="">Acesso: qualquer</option>
            <option value="ALL">Todos veem</option>
            {(hasPlayers || accessFilter === 'SOME') && <option value="SOME">Só alguns jogadores</option>}
            <option value="NONE">Só o mestre</option>
          </select>
        )}
        {scope === 'active' && <button type="button" className={styles.toggle} data-on={onlyUnlinked} aria-pressed={onlyUnlinked} onClick={() => setOnlyUnlinked((current) => !current)}>Sem ligação <b>{unlinkedCount}</b></button>}
        <span className={styles.total} role="status">{loading && !loadedFiles.length ? '' : plural(files.length, 'arquivo', 'arquivos')}</span>
        {viewMode === 'grid' && (
          <select aria-label="Ordenar por" value={sort.column} onChange={(event) => { const column = event.target.value as SortColumn; setSort({ column, descending: !['name', 'type'].includes(column) }); }}>
            {(Object.keys(SORT_LABELS) as SortColumn[]).map((column) => <option key={column} value={column}>{SORT_LABELS[column]}</option>)}
          </select>
        )}
        <div className={styles.view} role="group" aria-label="Visualização">
          <button type="button" aria-pressed={viewMode === 'list'} onClick={() => changeView('list')}>Tabela</button>
          <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => changeView('grid')}>Cartões</button>
        </div>
      </div>

      {count > 0 && (
        <div className={styles.selectionBar}>
          <span>{plural(count, 'selecionado', 'selecionados')}</span>
          {!allSelected && <Button size="sm" variant="ghost" onClick={() => selectAll(files.map((file) => file.id))}>Selecionar todos ({files.length})</Button>}
          <div className={styles.bulk}>
            {scope === 'active' && <Button size="sm" variant="secondary" onClick={() => runBulk('archive')}>Arquivar</Button>}
            {scope === 'archived' && <Button size="sm" variant="secondary" onClick={() => runBulk('restore')}>Restaurar</Button>}
            {scope === 'trash' && <Button size="sm" variant="secondary" onClick={() => runBulk('restoreFromTrash')}>Restaurar</Button>}
            {scope === 'trash'
              ? <Button size="sm" variant="danger" onClick={() => runBulk('permanentDelete')}>Excluir permanentemente</Button>
              : <Button size="sm" variant="danger" onClick={() => runBulk('trash')}>Mover para lixeira</Button>}
            <Button size="sm" variant="ghost" iconOnly icon={<X size={15} />} onClick={clear} aria-label="Limpar seleção" />
          </div>
        </div>
      )}

      {loadError ? (
        <div className={styles.padded}><EmptyState title="Não foi possível carregar os arquivos" description="Verifique sua conexão." action={<Button variant="secondary" onClick={() => void load()}>Tentar de novo</Button>} /></div>
      ) : loading && loadedFiles.length === 0 ? (
        <div className={styles.loading} role="status" aria-label="Carregando">{Array.from({ length: 12 }, (_, index) => <Skeleton key={index} height={22} width={`${88 - (index * 17) % 40}%`} radius="sm" />)}</div>
      ) : files.length === 0 ? (
        <div className={styles.padded}><EmptyState title={emptyCopy.title} description={emptyCopy.body} /></div>
      ) : viewMode === 'grid' ? (
        <div className={styles.grid}>
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              selected={selected.has(file.id)}
              onOpen={() => openFile(file)}
              onSelectToggle={() => toggle(file.id)}
              onToggleFavorite={() => toggleFavorite(file)}
              onContextMenu={(event) => setMenu({ x: event.clientX, y: event.clientY, file })}
            />
          ))}
        </div>
      ) : (
        <div className={styles.split}>
          <table className={styles.table} ref={tableRef}>
            <thead>
              <tr>
                <th scope="col" className={styles.checkCell}><input type="checkbox" aria-label="Selecionar todos" checked={allSelected} onChange={() => allSelected ? clear() : selectAll(files.map((file) => file.id))} /></th>
                {headerCell('name', styles.nameCell)}
                {headerCell('type', styles.typeCell)}
                <th scope="col" className={`${styles.tagCell} ${styles.optional}`}>Etiquetas</th>
                {headerCell('links', `${styles.number} ${styles.optional}`)}
                {headerCell('sessions', `${styles.number} ${styles.optional}`)}
                {headerCell('updatedAt', `${styles.dateCell} ${styles.optional}`)}
                <th scope="col" className={styles.menuCell}><span className="visually-hidden">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => {
                const links = linkCount(file);
                const fileTags = file.tags ?? [];
                return (
                  <tr
                    key={file.id}
                    data-id={file.id}
                    className={file.id === currentFile?.id ? styles.current : undefined}
                    data-selected={selected.has(file.id)}
                    onClick={() => chooseRow(file)}
                    onDoubleClick={() => openFile(file)}
                    onContextMenu={(event) => { event.preventDefault(); setCurrentId(file.id); setMenu({ x: event.clientX, y: event.clientY, file }); }}
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData('text/file-id', file.id)}
                  >
                    <td className={styles.checkCell} onClick={(event) => event.stopPropagation()}><input type="checkbox" aria-label={`Selecionar ${file.name}`} checked={selected.has(file.id)} onChange={() => toggle(file.id)} /></td>
                    <td className={styles.nameCell}><Link href={`/campaigns/${campaignId}/arquivos/${file.id}` as never} draggable={false} onClick={(event) => event.stopPropagation()} onFocus={() => setCurrentId(file.id)}>{file.name}</Link>{file.isFavorite && <Star size={12} fill="currentColor" role="img" aria-label="Favorito" />}</td>
                    <td className={styles.typeCell}><TypeLabel type={file.type} /></td>
                    <td className={`${styles.tagCell} ${styles.optional}`}>{fileTags.slice(0, 2).map(({ tag }) => <span key={tag.id}>{tag.name}</span>)}{fileTags.length > 2 && <small>+{fileTags.length - 2}</small>}</td>
                    <td className={`${styles.number} ${styles.optional} ${links ? '' : styles.warn}`}>{links}</td>
                    <td className={`${styles.number} ${styles.optional}`}>{file._count?.sessionLinks ?? 0}</td>
                    <td className={`${styles.dateCell} ${styles.optional}`}><ShortDate iso={file.updatedAt} /></td>
                    <td className={styles.menuCell}><button type="button" aria-label={`Mais ações para ${file.name}`} aria-haspopup="menu" onClick={(event) => { event.stopPropagation(); setMenu({ x: event.clientX, y: event.clientY, file }); }}><MoreHorizontal size={16} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {currentFile && <div className={styles.inspector}><FileInspector file={currentFile} onChanged={(patch) => patchFile(currentFile.id, patch)} onToggleFavorite={() => void toggleFavorite(currentFile)} /></div>}
        </div>
      )}

      <StatusItems>
        {count > 0 && <span>{plural(count, 'selecionado', 'selecionados')}</span>}
        <span>{plural(loadedFiles.length, 'arquivo', 'arquivos')}{unlinkedCount > 0 && `, ${unlinkedCount} sem ligação`}</span>
        {viewMode === 'list' && <><span><kbd>↑</kbd> <kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span></>}
      </StatusItems>

      {menu && <ContextMenu x={menu.x} y={menu.y} actions={contextActionsFor(menu.file)} onClose={() => setMenu(null)} />}

      {showNewModal && (
        <NewFileModal
          campaignId={campaignId}
          defaultType={activeType}
          onClose={() => setShowNewModal(false)}
          onCreated={(file) => {
            setShowNewModal(false);
            openFile(file);
          }}
        />
      )}
    </div>
  );
}
