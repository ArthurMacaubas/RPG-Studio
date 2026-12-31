'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { resolveSection } from '@/lib/campaignNavigation';
import styles from './SectionTabs.module.css';

export function SectionTabs({ campaignId }: { campaignId: string }) {
  const { section, tabHref } = resolveSection(usePathname() ?? '', campaignId);
  if (!section || !tabHref) return null;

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
