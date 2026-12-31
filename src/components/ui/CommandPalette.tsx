'use client';
'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Command, Search } from 'lucide-react';
import { searchApi, type GlobalSearchResult } from '@/lib/api';
import { FILE_TYPE_LABELS } from '@/types';
import { useDialog } from '@/hooks/useDialog';
import styles from './CommandPalette.module.css';

const OPEN_EVENT = 'rpg:abrir-busca';

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CommandPalette() {
  // Dentro da campanha o botão fica no cabeçalho, para não cobrir o conteúdo.
  const showTrigger = usePathname() === '/';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const dialogRef = useDialog<HTMLElement>(open, () => setOpen(false));
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    }
    const handleOpen = () => setOpen(true);
    window.addEventListener('keydown', handleKey);
    window.addEventListener(OPEN_EVENT, handleOpen);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener(OPEN_EVENT, handleOpen);
    };
  }, []);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let current = true;
    const timer = window.setTimeout(() => {
      searchApi.search(query).then((data) => { if (current) setResults(data.results); }).catch(() => { if (current) setResults([]); }).finally(() => { if (current) setLoading(false); });
    }, 180);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  function go(href: string) {
    setOpen(false);
    setQuery('');
    setResults([]);
    window.location.assign(href);
  }

  function resultHref(result: GlobalSearchResult) {
    return result.kind === 'campaign' ? `/campaigns/${result.campaignId}` : `/campaigns/${result.campaignId}/arquivos/${result.id}`;
  }

  return <>
    {showTrigger && <button type="button" className={styles.trigger} onClick={() => setOpen(true)} aria-label="Abrir busca global"><Search size={14} /><span>Buscar no Studio</span><kbd><Command size={11} />K</kbd></button>}
    {open && <div className={styles.backdrop} role="presentation" onMouseDown={() => setOpen(false)}><section ref={dialogRef} tabIndex={-1} className={styles.dialog} role="dialog" aria-modal="true" aria-label="Busca global" onMouseDown={(event) => event.stopPropagation()}><div className={styles.searchRow}><Search size={17} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar campanhas, pistas, NPCs, eventos..." aria-label="Buscar no Studio" /></div><div className={styles.results}><button type="button" onClick={() => go('/campaigns/new')} className={styles.result}><span className={styles.resultIcon}>+</span><span><strong>Nova campanha</strong><small>Criar uma nova mesa</small></span></button><button type="button" onClick={() => go('/convites')} className={styles.result}><span className={styles.resultIcon}>@</span><span><strong>Convites recebidos</strong><small>Ver convites para jogar</small></span></button>{loading && <p className={styles.noResults}>Buscando no Studio...</p>}{!loading && query.trim().length < 2 && <p className={styles.noResults}>Digite pelo menos 2 caracteres para buscar.</p>}{!loading && query.trim().length >= 2 && results.map((result) => <button type="button" key={`${result.kind}-${result.id}`} onClick={() => go(resultHref(result))} className={styles.result}><span className={styles.resultIcon}>{result.name.slice(0, 1).toUpperCase()}</span><span><strong>{result.name}</strong><small>{result.kind === 'campaign' ? 'Campanha' : `${FILE_TYPE_LABELS[result.type ?? 'DOCUMENT']} · ${result.campaignName}`}</small></span></button>)}{!loading && query.trim().length >= 2 && results.length === 0 && <p className={styles.noResults}>Nenhum resultado encontrado.</p>}</div><footer className={styles.footer}>Pressione <kbd>Esc</kbd> para fechar</footer></section></div>}
  </>;
}
