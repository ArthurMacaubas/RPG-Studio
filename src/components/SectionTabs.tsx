'use client';

import Link from 'next/link';
import { createContext, useContext } from 'react';
import { usePathname } from 'next/navigation';
import { resolveSection } from '@/lib/campaignNavigation';
import styles from './SectionTabs.module.css';

/** As abas são do Mestre; o jogador só tem as páginas do próprio menu. */
export const SectionTabsAllowed = createContext(true);

export function SectionTabs({ campaignId }: { campaignId: string }) {
  const { section, tabHref } = resolveSection(usePathname() ?? '', campaignId);
  const allowed = useContext(SectionTabsAllowed);
  if (!allowed || !section || !tabHref || section.tabs.length < 2) return null;

  return (
    <nav className={styles.tabs} aria-label={`Páginas de ${section.label}`}>
      {section.tabs.map((tab) => (
        <Link
          key={tab.href}
          href={`/campaigns/${campaignId}${tab.href}` as never}
          className={`${styles.tab} ${tab.href === tabHref ? styles.tabActive : ''}`}
          aria-current={tab.href === tabHref ? 'page' : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
