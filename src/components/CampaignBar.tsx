'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Eye, FolderOpen, Map, Network, Settings, Users, type LucideIcon } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { FavoritesDrawer } from '@/components/FavoritesDrawer';
import { SearchButton } from '@/components/SearchButton';
import { ThemeButton } from '@/components/ThemeButton';
import type { CampaignRole } from '@/lib/access';
import { CAMPAIGN_SECTIONS, resolveSection, type CampaignSectionId } from '@/lib/campaignNavigation';
import type { FavoriteFolder } from '@/types';
import styles from './Bar.module.css';

const SECTION_ICONS: Record<CampaignSectionId, LucideIcon> = {
  overview: Map,
  library: FolderOpen,
  investigation: Network,
  sessions: BookOpen,
  players: Users,
  settings: Settings
};

/** No celular os seis destinos dividem a largura da tela: o nome longo ganha uma versão curta. */
const SHORT_LABELS: Partial<Record<CampaignSectionId, string>> = { overview: 'Mapa', investigation: 'Quadro', settings: 'Ajustes' };

const PLAYER_ITEMS = [
  { href: '/jogador', label: 'Minha área', icon: Eye },
  { href: '/jogador/investigacao', label: 'Quadro compartilhado', icon: Network }
];

export function CampaignBar({ campaignId, campaignName, role, favoriteFolders = [] }: { campaignId: string; campaignName: string; role: CampaignRole; favoriteFolders?: FavoriteFolder[] }) {
  const pathname = usePathname() ?? '';
  const base = `/campaigns/${campaignId}`;
  const activeSectionId = resolveSection(pathname, campaignId).section?.id;
  const items = role === 'PLAYER'
    ? PLAYER_ITEMS.map((item) => ({ ...item, short: item.label, active: pathname === `${base}${item.href}` }))
    : CAMPAIGN_SECTIONS.map(({ id, href, label }) => ({ href, label, short: SHORT_LABELS[id] ?? label, icon: SECTION_ICONS[id], active: activeSectionId === id }));

  return (
    <header className={`${styles.bar} ${styles.campaignBar}`}>
      <div className={styles.identity}>
        <Link href="/" className={styles.home} aria-label="Todas as campanhas" title="Todas as campanhas"><BrandMark /></Link>
        <Link href={base as never} className={styles.campaign}>{campaignName}</Link>
      </div>
      <nav className={styles.nav} aria-label="Principal">
        {items.map(({ href, label, short, icon: Icon, active }) => (
          <Link key={href} href={`${base}${href}` as never} className={`${styles.navItem} ${active ? styles.navItemActive : ''}`} aria-current={active ? (role === 'PLAYER' ? 'page' : 'true') : undefined}>
            <Icon size={18} aria-hidden="true" />
            <span className={styles.long}>{label}</span>
            <span className={styles.short} aria-hidden="true">{short}</span>
          </Link>
        ))}
      </nav>
      <div className={styles.tools}>
        <SearchButton />
        {role !== 'PLAYER' && <FavoritesDrawer campaignId={campaignId} initialFolders={favoriteFolders} />}
        <ThemeButton />
      </div>
    </header>
  );
}
