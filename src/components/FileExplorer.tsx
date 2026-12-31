'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Plus, Search, LayoutGrid, List, Archive, Trash2, Star, StarOff, Copy, RotateCcw, X } from 'lucide-react';
import { FileCard } from './FileCard';
import { FileListRow } from './FileListRow';
import { NewFileModal } from './NewFileModal';
import { ContextMenu, type ContextMenuAction } from './ContextMenu';
import { filesApi, tagsApi } from '@/lib/api';
import { useDebounce } from '@/hooks/useDebounce';
import { useSelection } from '@/hooks/useSelection';
import type { CampaignFile, ExplorerScope, FileType, SortField, Tag, ViewMode } from '@/types';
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

const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: 'updatedAt', label: 'Última alteração' },
  { value: 'createdAt', label: 'Data de criação' },
  { value: 'name', label: 'Nome' },
  { value: 'type', label: 'Tipo' }
];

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
  const [files, setFiles] = useState<CampaignFile[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [activeTagIds, setActiveTagIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [sort, setSort] = useState<SortField>('updatedAt');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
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
          tagIds: activeTagIds.length ? activeTagIds : undefined,
          sort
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
  }, [campaignId, scope, activeType, debouncedSearch, activeTagIds, sort]);

  useEffect(() => {
    load();
  }, [load]);

  // Um item que saiu do filtro não pode continuar selecionado sem aparecer: a ação em lote o levaria junto.
  useEffect(() => { clear(); }, [clear, activeType, debouncedSearch, activeTagIds, scope]);

  useEffect(() => {
    try { if (localStorage.getItem(VIEW_KEY) === 'list') setViewMode('list'); } catch { /* Sem armazenamento, fica a grade. */ }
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
    if (debouncedSearch || activeTagIds.length) return { title: 'Nenhum resultado', body: 'Ajuste a busca ou os filtros de tag.' };
    return {
      title: activeType ? `Nada em ${FILE_TYPE_LABELS[activeType]} ainda` : 'Nenhum arquivo ainda',
      body: 'Crie o primeiro pelo botão acima.'
    };
  }, [scope, debouncedSearch, activeTagIds, activeType]);

  return (
    <div className={styles.page}>
      <PageHeader title={title} actions={scope === 'active' && <Button icon={<Plus size={15} />} onClick={() => setShowNewModal(true)}>{fixedType ? 'Novo mapa' : 'Novo arquivo'}</Button>} />

      <div className={fixedType ? undefined : styles.split}>
      {!fixedType && (
        <div className={styles.typeRow} role="group" aria-label="Filtrar por tipo">
          <button type="button" className={`${styles.typeChip} ${!activeType ? styles.typeChipActive : ''}`} aria-pressed={!activeType} onClick={() => selectType()}>Todos</button>
          {LIBRARY_TYPES.map(({ type, label }) => (
            <button type="button" key={type} className={`${styles.typeChip} ${activeType === type ? styles.typeChipActive : ''}`} aria-pressed={activeType === type} onClick={() => selectType(type)}>{label}</button>
          ))}
          <select
            className={`${styles.typeChip} ${OTHER_LIBRARY_TYPES.some(({ type }) => type === activeType) ? styles.typeChipActive : ''}`}
            aria-label="Outros tipos"
            value={OTHER_LIBRARY_TYPES.some(({ type }) => type === activeType) ? activeType : ''}
            onChange={(event) => selectType(parseLibraryType(event.target.value))}
          >
            <option value="">Outros tipos</option>
            {OTHER_LIBRARY_TYPES.map(({ type, label }) => <option key={type} value={type}>{label}</option>)}
          </select>
        </div>
      )}

      <div className={styles.results}>
      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Buscar por nome ou conteúdo..."
            value={search}
            aria-label="Buscar arquivos"
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className={styles.select} aria-label="Ordenar por" value={sort} onChange={(e) => setSort(e.target.value as SortField)}>
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <div className={styles.viewToggle}>
          <button
            className={`${styles.viewButton} ${viewMode === 'grid' ? styles.viewButtonActive : ''}`}
            aria-pressed={viewMode === 'grid'}
            onClick={() => changeView('grid')}
            aria-label="Visualização em grade"
          >
            <LayoutGrid size={15} />
          </button>
          <button
            className={`${styles.viewButton} ${viewMode === 'list' ? styles.viewButtonActive : ''}`}
            aria-pressed={viewMode === 'list'}
            onClick={() => changeView('list')}
            aria-label="Visualização em lista"
          >
            <List size={15} />
          </button>
        </div>
      </div>

      {tags.length > 0 && (
        <div className={styles.tagFilterRow}>
          {tags.map((tag) => {
            const active = activeTagIds.includes(tag.id);
            return (
              <button
                key={tag.id}
                aria-pressed={active}
                className={`${styles.tagFilterChip} ${active ? styles.tagFilterChipActive : ''}`}
                onClick={() =>
                  setActiveTagIds((prev) => (active ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]))
                }
              >
                {tag.name}
              </button>
            );
          })}
        </div>
      )}

      {count > 0 && (
        <div className={styles.selectionBar}>
          <span>{plural(count, 'selecionado', 'selecionados')}</span>
          {!allSelected && <button className={styles.selectionButton} onClick={() => selectAll(files.map((file) => file.id))}>Selecionar todos ({files.length})</button>}
          <div className={styles.selectionSpacer} />
          {scope === 'active' && (
            <>
              <button className={styles.selectionButton} onClick={() => runBulk('archive')}>
                Arquivar
              </button>
              <button className={`${styles.selectionButton} ${styles.selectionButtonDanger}`} onClick={() => runBulk('trash')}>
                Mover para lixeira
              </button>
            </>
          )}
          {scope === 'archived' && (
            <>
              <button className={styles.selectionButton} onClick={() => runBulk('restore')}>
                Restaurar
              </button>
              <button className={`${styles.selectionButton} ${styles.selectionButtonDanger}`} onClick={() => runBulk('trash')}>
                Mover para lixeira
              </button>
            </>
          )}
          {scope === 'trash' && (
            <>
              <button className={styles.selectionButton} onClick={() => runBulk('restoreFromTrash')}>
                Restaurar
              </button>
              <button className={`${styles.selectionButton} ${styles.selectionButtonDanger}`} onClick={() => runBulk('permanentDelete')}>
                Excluir permanentemente
              </button>
            </>
          )}
          <button className={styles.selectionButton} onClick={clear} aria-label="Limpar seleção">
            <X size={13} />
          </button>
        </div>
      )}

      {loadError ? (
        <EmptyState title="Não foi possível carregar os arquivos" description="Verifique sua conexão." action={<Button variant="secondary" onClick={() => void load()}>Tentar de novo</Button>} />
      ) : loading && files.length === 0 ? (
        <div className={styles.grid} role="status" aria-label="Carregando">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} height={178} radius="lg" />)}</div>
      ) : files.length === 0 ? (
        <EmptyState title={emptyCopy.title} description={emptyCopy.body} />
      ) : viewMode === 'grid' ? (
        <div className={styles.grid}>
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              selected={selected.has(file.id)}
              onOpen={() => openFile(file)}
              onSelectToggle={(e) => {
                e.stopPropagation();
                toggle(file.id);
              }}
              onToggleFavorite={() => toggleFavorite(file)}
              onContextMenu={(e) => setMenu({ x: e.clientX, y: e.clientY, file })}
            />
          ))}
        </div>
      ) : (
        <div className={styles.list}>
          {files.map((file) => (
            <FileListRow
              key={file.id}
              file={file}
              selected={selected.has(file.id)}
              onOpen={() => openFile(file)}
              onSelectToggle={() => toggle(file.id)}
              onToggleFavorite={() => toggleFavorite(file)}
              onContextMenu={(e) => setMenu({ x: e.clientX, y: e.clientY, file })}
            />
          ))}
        </div>
      )}

      </div>
      </div>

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
