'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { TypeLabel } from '@/components/TypeLabel';
import { useDialog } from '@/hooks/useDialog';
import { useTheme } from '@/hooks/useTheme';
import { searchApi, type GlobalSearchResult } from '@/lib/api';
import { FILE_TYPE_LABELS } from '@/types';
import styles from './CommandPalette.module.css';

export type Command = { label: string; keys?: string[]; run: () => void };

const OPEN_EVENT = 'rpg:abrir-busca';
let contextCommands: Command[] = [];

/** Comandos da campanha aberta, somados aos que valem em todo o site. */
export function setPaletteCommands(commands: Command[]) {
  contextCommands = commands;
}

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function CommandPalette() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const dialogRef = useDialog<HTMLElement>(open, close);
  const listRef = useRef<HTMLDivElement>(null);
  const term = query.trim();

  function close() {
    setOpen(false);
    setQuery('');
    setResults([]);
    setActive(0);
  }

  useEffect(() => {
    const show = () => setOpen(true);
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        show();
      }
    }
    window.addEventListener('keydown', handleKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, []);

  useEffect(() => {
    setActive(0);
    if (!open || term.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let current = true;
    const timer = window.setTimeout(() => {
      searchApi.search(term).then((data) => { if (current) setResults(data.results); }).catch(() => { if (current) setResults([]); }).finally(() => { if (current) setLoading(false); });
    }, 180);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [open, term]);

  const commands = useMemo(() => {
    if (!open) return [];
    const all: Command[] = [
      ...contextCommands,
      { label: `Usar o tema ${theme === 'dark' ? 'claro' : 'escuro'}`, run: toggleTheme },
      { label: 'Suas campanhas', run: () => router.push('/') },
      { label: 'Nova campanha', run: () => router.push('/campaigns/new') },
      { label: 'Convites recebidos', run: () => router.push('/convites') },
      { label: 'Sua conta', run: () => router.push('/conta') }
    ];
    return term ? all.filter(({ label }) => plain(term).split(/\s+/).every((word) => plain(label).includes(word))) : all;
  }, [open, router, term, theme, toggleTheme]);

  if (!open) return null;

  // Buscando algo, o arquivo encontrado vem antes do comando de nome parecido.
  const options = [
    ...results.map((result) => ({ key: `${result.kind}-${result.id}`, result, keys: undefined, label: result.name, run: () => router.push((result.kind === 'campaign' ? `/campaigns/${result.campaignId}` : `/campaigns/${result.campaignId}/arquivos/${result.id}`) as never) })),
    ...commands.map((command) => ({ key: command.label, result: null, ...command }))
  ];

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    close();
    option.run();
  }

  function onKeyDown(event: ReactKeyboardEvent) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step && options.length) {
      event.preventDefault();
      const next = (active + step + options.length) % options.length;
      setActive(next);
      listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(active);
    }
  }

  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section ref={dialogRef} tabIndex={-1} className={styles.dialog} role="dialog" aria-modal="true" aria-label="Buscar ou executar um comando">
        <div className={styles.searchRow}>
          <Search size={17} aria-hidden="true" />
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onKeyDown} placeholder="Arquivo, campanha ou comando" aria-label="Buscar no Studio" role="combobox" aria-expanded="true" aria-controls="resultados-da-busca" aria-activedescendant={options[active] ? `opcao-${active}` : undefined} autoComplete="off" />
          <kbd>Esc</kbd>
        </div>
        <div className={styles.results} id="resultados-da-busca" role="listbox" aria-label="Resultados" ref={listRef}>
          {options.map((option, index) => (
            <div key={option.key} id={`opcao-${index}`} role="option" aria-selected={index === active} className={`${styles.result} ${index === active ? styles.active : ''}`} onMouseMove={() => setActive(index)} onClick={() => choose(index)}>
              {option.result?.type ? <TypeLabel type={option.result.type}>{option.label}</TypeLabel> : <span>{option.label}</span>}
              {option.result && <small>{option.result.kind === 'campaign' ? 'Campanha' : `${FILE_TYPE_LABELS[option.result.type ?? 'DOCUMENT']} em ${option.result.campaignName}`}</small>}
              {option.keys && <small>{option.keys.map((key) => <kbd key={key}>{key}</kbd>)}</small>}
            </div>
          ))}
        </div>
        <p className={styles.note} role="status">{loading ? 'Buscando...' : options.length === 0 ? `Nada encontrado para “${term}”.` : results.length ? `${results.length === 1 ? '1 resultado' : `${results.length} resultados`}` : 'Setas para escolher, Enter para abrir.'}</p>
      </section>
    </div>
  );
}
