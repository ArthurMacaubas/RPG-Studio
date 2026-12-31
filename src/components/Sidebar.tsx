'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { BookOpen, Eye, FolderOpen, LayoutDashboard, Menu, Moon, Network, Settings, Sun, Users, X, type LucideIcon } from 'lucide-react';
import styles from './Sidebar.module.css';
import { useTheme } from '@/hooks/useTheme';
import { FavoritesSection } from './FavoritesSection';
import type { FavoriteFolder } from '@/types';
import type { CampaignRole } from '@/lib/access';
import { CAMPAIGN_SECTIONS, resolveSection, type CampaignSectionId } from '@/lib/campaignNavigation';

const SECTION_ICONS: Record<CampaignSectionId, LucideIcon> = {
  overview: LayoutDashboard,
  library: FolderOpen,
  investigation: Network,
  sessions: BookOpen,
  players: Users,
  settings: Settings
};

const PLAYER_NAV_ITEMS = [
  { href: '/jogador', label: 'Minha área', icon: Eye },
  { href: '/jogador/investigacao', label: 'Quadro compartilhado', icon: Network }
];

interface SidebarProps {
  campaignId: string;
  campaignName?: string;
  role?: CampaignRole;
  favoriteFolders?: FavoriteFolder[];
}

export function Sidebar({ campaignId, campaignName, role, favoriteFolders = [] }: SidebarProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const base = `/campaigns/${campaignId}`;

  const activeSectionId = resolveSection(pathname ?? '', campaignId).section?.id;

  function closeMobile() {
    setMobileOpen(false);
  }

  return (
    <>
      <button type="button" className={styles.mobileToggle} onClick={() => setMobileOpen(true)} aria-label="Abrir navegação" aria-expanded={mobileOpen}>
        <Menu size={20} />
      </button>
      {mobileOpen && <button type="button" className={styles.mobileOverlay} onClick={closeMobile} aria-label="Fechar navegação" />}
      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`} aria-label="Navegação da campanha">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true" />
          <div className={styles.brandCopy}><span>RPG Campaign Studio</span><small>{campaignName ?? 'Campanha'}</small></div>
          <button type="button" className={styles.mobileClose} onClick={closeMobile} aria-label="Fechar navegação"><X size={18} /></button>
        </div>

        <nav className={styles.section} aria-label="Principal">
          {role === 'PLAYER'
            ? PLAYER_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = pathname === `${base}${href}`;
                return <Link key={href} href={`${base}${href}` as never} className={`${styles.navItem} ${active ? styles.navItemActive : ''}`} aria-current={active ? 'page' : undefined} onClick={closeMobile}><Icon />{label}</Link>;
              })
            : CAMPAIGN_SECTIONS.map(({ id, href, label }) => {
                const Icon = SECTION_ICONS[id];
                const active = activeSectionId === id;
                return <Link key={id} href={`${base}${href}` as never} className={`${styles.navItem} ${active ? styles.navItemActive : ''}`} aria-current={active ? 'true' : undefined} onClick={closeMobile}><Icon />{label}</Link>;
              })}
        </nav>

        {role !== 'PLAYER' && <FavoritesSection campaignId={campaignId} initialFolders={favoriteFolders} />}

        <div className={styles.spacer} />
        <div className={styles.footer}>
          <button className={styles.themeToggle} onClick={toggleTheme} aria-label={`Ativar tema ${theme === 'dark' ? 'claro' : 'escuro'}`}>
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
          </button>
        </div>
      </aside>
    </>
  );
}
