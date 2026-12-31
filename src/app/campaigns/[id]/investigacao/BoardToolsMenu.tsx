'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, Wrench } from 'lucide-react';
import styles from './boardToolsMenu.module.css';

export type BoardPanel = 'filters' | 'diagnostics' | 'hypotheses' | 'annotations' | 'views' | 'layout';

export type BoardTool = { panel: BoardPanel; label: string; hint: string; icon: ReactNode; badge?: string; disabled?: boolean };

export default function BoardToolsMenu({ active, items, onSelect }: { active: BoardPanel | null; items: BoardTool[]; onSelect: (panel: BoardPanel) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const activeItem = items.find((item) => item.panel === active);

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]:not(:disabled)')?.focus();
    const closeOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onMenuKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:not(:disabled)') ?? []);
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button ref={triggerRef} type="button" className={`${styles.trigger} ${activeItem ? styles.triggerActive : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Wrench size={13} />
        Ferramentas{activeItem ? `: ${activeItem.label}` : ''}
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className={styles.menu} role="menu" aria-label="Ferramentas do quadro" onKeyDown={onMenuKeyDown}>
          {items.map((item) => (
            <button key={item.panel} type="button" role="menuitemradio" aria-checked={item.panel === active} tabIndex={-1} disabled={item.disabled} className={styles.item} onClick={() => { onSelect(item.panel); close(); }}>
              {item.icon}
              <span><strong>{item.label}</strong><small>{item.hint}</small></span>
              {item.badge && <em>{item.badge}</em>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
