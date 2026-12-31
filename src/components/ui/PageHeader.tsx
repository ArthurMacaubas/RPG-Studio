'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { SectionTabs } from '@/components/SectionTabs';
import { openCommandPalette } from '@/components/ui/CommandPalette';
import styles from './PageHeader.module.css';

/** Barra de topo de todas as telas da campanha: onde estou, busca e ações. */
export function PageHeader({ title, parent, description, actions }: { title: string; parent?: { label: string; href: string }; description?: ReactNode; actions?: ReactNode }) {
  const campaignId = /^\/campaigns\/([^/]+)/.exec(usePathname() ?? '')?.[1];
  return <>
    <header className={styles.bar}>
      <div className={styles.where}>
        {parent && <><Link href={parent.href as never}>{parent.label}</Link><span aria-hidden="true">/</span></>}
        <h1 title={title}>{title}</h1>
      </div>
      <button type="button" className={styles.search} onClick={openCommandPalette} aria-label="Buscar arquivo ou comando"><Search size={17} aria-hidden="true" /><span>Buscar arquivo ou comando</span><kbd>Ctrl K</kbd></button>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
    {campaignId && <SectionTabs campaignId={campaignId} />}
    {description && <div className={styles.description}>{description}</div>}
  </>;
}
