'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Star, X } from 'lucide-react';
import { FavoritesSection } from '@/components/FavoritesSection';
import type { FavoriteFolder } from '@/types';
import barStyles from './Bar.module.css';
import styles from './FavoritesDrawer.module.css';

/** Favoritos à mão, sem ocupar a tela. Arrastar um arquivo abre a gaveta para recebê-lo. */
export function FavoritesDrawer({ campaignId, initialFolders }: { campaignId: string; initialFolders: FavoriteFolder[] }) {
  const [open, setOpen] = useState(false);
  const openedByDrag = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    function onDragStart(event: DragEvent) {
      if (!event.dataTransfer?.types.includes('text/file-id')) return;
      // Mudar a página durante o próprio dragstart cancela o arraste em alguns navegadores.
      window.setTimeout(() => setOpen((current) => {
        if (!current) openedByDrag.current = true;
        return true;
      }));
    }
    function onDragEnd() {
      if (!openedByDrag.current) return;
      openedByDrag.current = false;
      setOpen(false);
    }
    window.addEventListener('dragstart', onDragStart);
    window.addEventListener('dragend', onDragEnd);
    return () => {
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('dragend', onDragEnd);
    };
  }, []);

  // Escolher um favorito leva a outra página: a gaveta já cumpriu seu papel.
  useEffect(() => setOpen(false), [pathname]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <>
      <button ref={buttonRef} type="button" className={`${barStyles.tool} ${open ? barStyles.toolActive : ''}`} onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-controls="favoritos" aria-label="Favoritos" title="Favoritos">
        <Star size={18} aria-hidden="true" /><span className={barStyles.toolText}>Favoritos</span>
      </button>
      <aside id="favoritos" className={styles.drawer} hidden={!open} aria-label="Favoritos" onKeyDown={(event) => { if (event.key === 'Escape' && !event.defaultPrevented) close(); }}>
        <div className={styles.head}>
          <h2>Favoritos</h2>
          <button type="button" className={styles.close} onClick={close} aria-label="Fechar favoritos"><X size={18} /></button>
        </div>
        <FavoritesSection campaignId={campaignId} initialFolders={initialFolders} />
      </aside>
    </>
  );
}
