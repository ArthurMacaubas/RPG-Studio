'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { DiceButton, DiceTray } from '@/components/Rolls';
import { FavoritesDrawer } from '@/components/FavoritesDrawer';
import { NavIcon, type NavIconName } from '@/components/NavIcon';
import { PlayersProvider } from '@/components/PlayerAccess';
import { SectionTabsAllowed } from '@/components/SectionTabs';
import { StatusProvider } from '@/components/StatusBar';
import { TableProvider, useTable } from '@/components/TableProvider';
import { ThemeButton } from '@/components/ThemeButton';
import { TypeLabel } from '@/components/TypeLabel';
import { setPaletteCommands } from '@/components/ui/CommandPalette';
import { Modal } from '@/components/Modal';
import { useShortcuts } from '@/hooks/useShortcuts';
import { campaignsApi, SAVED } from '@/lib/api';
import type { CampaignRole } from '@/lib/access';
import { CAMPAIGN_MENU, LIBRARY_TYPES, libraryHref, OTHER_LIBRARY_TYPES, resolveMenu } from '@/lib/campaignNavigation';
import { plural } from '@/lib/plural';
import type { CampaignCounts, CampaignPlayer, FavoriteFolder, SystemType } from '@/types';
import styles from './CampaignShell.module.css';

type Item = { id: string; icon: NavIconName; label: string; short?: string; href: string; count?: number };

const PLAYER_ITEMS: Item[] = [
  { id: 'overview', icon: 'overview', label: 'Minha área', href: '/jogador' },
  { id: 'investigation', icon: 'investigation', label: 'Quadro compartilhado', short: 'Quadro', href: '/jogador/investigacao' }
];
const PHONE_ITEMS = ['overview', 'library', 'investigation', 'sessions'];
const NO_PLAYERS: CampaignPlayer[] = [];
const SECONDARY = 'transfer';

const SHORTCUTS: [keys: string[], action: string][] = [
  [['Ctrl', 'K'], 'Buscar ou executar um comando'],
  [['N'], 'Novo arquivo'],
  [['R'], 'Abrir os dados'],
  ...CAMPAIGN_MENU.flatMap(({ key, label }): [string[], string][] => key ? [[['G', key.toUpperCase()], `Ir para ${label}`]] : []),
  [['?'], 'Mostrar estes atalhos']
];

const SCREEN_SHORTCUTS: [keys: string[], action: string][] = [
  [['E'], 'Editar o arquivo aberto'],
  [['↑', '↓'], 'Andar pela tabela da Biblioteca'],
  [['Enter'], 'Abrir o arquivo da linha'],
  [['A'], 'Adicionar ao quadro'],
  [['C'], 'Conectar fichas no quadro'],
  [['F'], 'Mostrar o quadro inteiro'],
  [['T'], 'Próximo turno do combate'],
  [['D'], 'Dar dano ou cura no combate'],
  [['Espaço'], 'Próxima cena da sessão']
];

function Keys({ keys }: { keys: string[] }) {
  return <span className={styles.keys}>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</span>;
}

type Props = {
  campaignId: string;
  campaignName: string;
  system: SystemType;
  cover: { thumb: string; focus: number };
  role: CampaignRole;
  favoriteFolders?: FavoriteFolder[];
  initialCounts: CampaignCounts | null;
  children: ReactNode;
};

export function CampaignShell(props: Props) {
  return <TableProvider campaignId={props.campaignId} system={props.system} isOwner={props.role !== 'PLAYER'}><Shell {...props} /></TableProvider>;
}

function Shell({ campaignId, campaignName, cover, role, favoriteFolders = [], initialCounts, children }: Props) {
  const { trayOpen, setTrayOpen } = useTable();
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const openType = useSearchParams()?.get('tipo') ?? null;
  const isOwner = role !== 'PLAYER';
  const base = `/campaigns/${campaignId}`;
  const [counts, setCounts] = useState(initialCounts);
  const [savedAt, setSavedAt] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [status, setStatus] = useState<HTMLElement | null>(null);
  const going = useRef(0);
  const { item: activeItem, pageHref } = resolveMenu(pathname, campaignId);

  const refresh = useCallback(() => {
    if (isOwner) campaignsApi.counts(campaignId).then(setCounts).catch(() => undefined);
  }, [campaignId, isOwner]);

  useEffect(() => { setMenuOpen(false); setTrayOpen(false); }, [pathname, setTrayOpen]);

  // O salvamento automático grava várias vezes seguidas: conta uma vez, depois que ele sossega.
  useEffect(() => {
    let timer = 0;
    const onSaved = () => {
      setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 700);
    };
    window.addEventListener(SAVED, onSaved);
    return () => {
      window.removeEventListener(SAVED, onSaved);
      window.clearTimeout(timer);
    };
  }, [refresh]);

  const go = useCallback((href: string) => router.push(`${base}${href}` as never), [base, router]);

  useEffect(() => {
    setPaletteCommands(isOwner ? [
      { label: 'Novo arquivo', keys: ['N'], run: () => go('/arquivos?novo=1') },
      { label: 'Abrir a mesa de jogo', run: () => go('/sala') },
      ...CAMPAIGN_MENU.flatMap((item) => [
        { label: `Ir para ${item.label}`, keys: item.key ? ['G', item.key.toUpperCase()] : undefined, run: () => go(item.href) },
        ...(item.pages ?? []).filter((page) => page.href !== item.href && page.href !== '/sala').map((page) => ({ label: `Ir para ${page.label}`, run: () => go(page.href) }))
      ])
    ] : PLAYER_ITEMS.map((item) => ({ label: `Ir para ${item.label}`, run: () => go(item.href) })));
    return () => setPaletteCommands([]);
  }, [go, isOwner]);

  // “G” espera a segunda tecla por um instante; fora desse tempo a tecla volta a valer sozinha.
  const letters = Object.fromEntries(CAMPAIGN_MENU.flatMap(({ key, href }) => key ? [[key, href]] : []));
  useEffect(() => {
    if (!isOwner) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (Date.now() > going.current) return;
      going.current = 0;
      const href = letters[event.key.toLowerCase()];
      if (href === undefined || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      go(href);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, isOwner]);
  const openDice = () => { setMenuOpen(false); setTrayOpen(!trayOpen); };
  useShortcuts(isOwner ? {
    r: openDice,
    g: () => { going.current = Date.now() + 1200; },
    n: () => go('/arquivos?novo=1'),
    '?': () => setHelpOpen(true)
  } : { r: openDice });

  const totals: Partial<Record<string, number>> = counts ? { library: counts.files, investigation: counts.board, sessions: counts.sessions, timeline: counts.events, players: counts.players.length, trash: counts.trashed } : {};
  const items: Item[] = isOwner ? CAMPAIGN_MENU.map((item) => ({ id: item.id, icon: item.id, label: item.label, short: item.id === 'investigation' ? 'Quadro' : undefined, href: item.href, count: totals[item.id] })) : PLAYER_ITEMS;
  const isActive = (item: Item) => isOwner ? activeItem?.id === item.id : pathname === `${base}${item.href}`;
  const types = [...LIBRARY_TYPES, ...OTHER_LIBRARY_TYPES].filter(({ type }) => counts?.byType[type]);

  return (
    <PlayersProvider value={counts?.players ?? NO_PLAYERS}>
    <SectionTabsAllowed.Provider value={isOwner}>
    <StatusProvider value={status}>
      <div className={styles.shell}>
        <aside className={`${styles.side} ${menuOpen ? styles.sideOpen : ''}`} id="menu-da-campanha">
          <div className={styles.identity}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover.thumb} alt="" style={{ objectPosition: `${cover.focus}% 30%` }} />
            <Link href="/" className={styles.home} aria-label="Todas as campanhas" title="Todas as campanhas"><BrandMark size={27} /></Link>
            <Link href={(isOwner ? base : `${base}/jogador`) as never} className={styles.campaign}>{campaignName}</Link>
          </div>
          <nav className={styles.menu} aria-label="Principal">
            {items.map((item) => {
              const active = isActive(item);
              const entry = CAMPAIGN_MENU.find(({ id }) => id === item.id);
              const exact = pathname === `${base}${item.href}` && !openType;
              return (
                <div key={item.id} className={item.id === SECONDARY ? styles.divided : undefined}>
                  <Link href={`${base}${item.href}` as never} className={`${styles.item} ${active ? styles.active : ''}`} aria-current={active ? (exact ? 'page' : 'true') : undefined}>
                    <NavIcon name={item.icon} /><span>{item.label}</span>{item.count ? <em>{item.count}</em> : null}
                  </Link>
                  {active && isOwner && item.id === 'library' && types.map(({ type, label }) => (
                    <Link key={type} href={libraryHref(campaignId, type) as never} className={`${styles.sub} ${openType === type ? styles.subActive : ''}`} aria-current={openType === type ? 'page' : undefined}><TypeLabel type={type}>{label}</TypeLabel><em>{counts?.byType[type]}</em></Link>
                  ))}
                  {active && isOwner && entry?.pages?.map((page) => (
                    <Link key={page.href} href={`${base}${page.href}` as never} className={`${styles.sub} ${pageHref === page.href ? styles.subActive : ''}`} aria-current={pageHref === page.href ? 'page' : undefined}>{page.label}</Link>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className={styles.tools}>
            <DiceButton />
            {isOwner && <FavoritesDrawer campaignId={campaignId} initialFolders={favoriteFolders} />}
            <ThemeButton />
          </div>
        </aside>
        <DiceTray />
        {menuOpen && <button type="button" className={styles.veil} onClick={() => setMenuOpen(false)} aria-label="Fechar o menu" />}

        {children}

        <footer className={styles.status} aria-label="Barra de status">
          <div className={styles.statusItems} ref={setStatus} />
          {counts && <div className={styles.totals}><span>{plural(counts.files, 'arquivo', 'arquivos')}, {plural(counts.links, 'ligação', 'ligações')}</span><span>{plural(counts.sessions, 'sessão', 'sessões')}</span><span>{plural(counts.players.length, 'jogador', 'jogadores')}</span></div>}
          <div className={styles.statusEnd}>
            {isOwner && <button type="button" onClick={() => setHelpOpen(true)}>Atalhos <kbd>?</kbd></button>}
            {savedAt && <span role="status">Salvo às {savedAt}</span>}
          </div>
        </footer>

        <nav className={styles.phone} aria-label="Atalhos do celular">
          {(isOwner ? items.filter(({ id }) => PHONE_ITEMS.includes(id)) : items).map((item) => (
            <Link key={item.id} href={`${base}${item.href}` as never} className={isActive(item) ? styles.phoneActive : ''} aria-current={isActive(item) ? 'true' : undefined}><NavIcon name={item.icon} />{item.short ?? item.label}</Link>
          ))}
          <button type="button" className={trayOpen ? styles.phoneActive : ''} onClick={openDice} aria-expanded={trayOpen} aria-controls="dados"><NavIcon name="dice" />Dados</button>
          <button type="button" className={activeItem && isOwner && !PHONE_ITEMS.includes(activeItem.id) ? styles.phoneActive : ''} onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-controls="menu-da-campanha"><NavIcon name="more" />Mais</button>
        </nav>
      </div>

      {helpOpen && <Modal title="Atalhos do teclado" onClose={() => setHelpOpen(false)}>
        {[SHORTCUTS, SCREEN_SHORTCUTS].map((list, index) => (
          <section key={index} className={styles.help}>
            <h3>{index ? 'Em cada tela' : 'Em qualquer tela'}</h3>
            <dl>{list.map(([keys, action]) => <div key={action}><dt><Keys keys={keys} /></dt><dd>{action}</dd></div>)}</dl>
          </section>
        ))}
      </Modal>}
    </StatusProvider>
    </SectionTabsAllowed.Provider>
    </PlayersProvider>
  );
}
