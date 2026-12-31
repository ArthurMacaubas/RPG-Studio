'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import styles from './Tabs.module.css';

/** Todas as abas continuam montadas: trocar de aba não descarta texto digitado. */
export function Tabs({ label, tabs, initialId }: { label: string; initialId?: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const baseId = useId();
  const [activeId, setActiveId] = useState(initialId ?? tabs[0]?.id);
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = (tabs.findIndex((tab) => tab.id === activeId) + step + tabs.length) % tabs.length;
    setActiveId(tabs[index]?.id);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index]?.focus();
  }

  return (
    <div>
      <div className={styles.list} role="tablist" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" id={`${baseId}-${tab.id}-tab`} aria-controls={`${baseId}-${tab.id}`} aria-selected={tab.id === activeId} tabIndex={tab.id === activeId ? 0 : -1} className={`${styles.tab} ${tab.id === activeId ? styles.tabActive : ''}`} onClick={() => setActiveId(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`${baseId}-${tab.id}`} aria-labelledby={`${baseId}-${tab.id}-tab`} hidden={tab.id !== activeId}>
          <div className={styles.content}>{tab.content}</div>
        </div>
      ))}
    </div>
  );
}
