'use client';

import { useEffect, useRef } from 'react';
import { useOutsideClick } from '@/hooks/useOutsideClick';
import styles from './ContextMenu.module.css';

export interface ContextMenuAction {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  divider?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  actions: ContextMenuAction[];
  onClose: () => void;
}

// Backs both right-click and the "..." action button — same component,
// same action list, so behavior never drifts between the two entry points.
export function ContextMenu({ x, y, actions, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, onClose);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const menu = ref.current;
    const items = () => Array.from(menu?.querySelectorAll('button') ?? []);
    items()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const all = items();
      const index = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(index + (event.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previous?.isConnected && (document.activeElement === document.body || menu?.contains(document.activeElement))) previous.focus();
    };
  }, []);

  const clampedX = Math.min(x, typeof window !== 'undefined' ? window.innerWidth - 210 : x);
  const clampedY = Math.min(y, typeof window !== 'undefined' ? window.innerHeight - actions.length * 34 - 20 : y);

  return (
    <div ref={ref} className={styles.menu} role="menu" style={{ left: clampedX, top: clampedY }}>
      {actions.map((action, i) => (
        <div key={action.label}>
          {action.divider && <div className={styles.divider} />}
          <button
            type="button"
            role="menuitem"
            className={`${styles.item} ${action.danger ? styles.itemDanger : ''}`}
            onClick={() => {
              action.onClick();
              onClose();
            }}
          >
            {action.icon}
            {action.label}
          </button>
        </div>
      ))}
    </div>
  );
}
