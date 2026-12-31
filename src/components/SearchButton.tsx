'use client';

import { Search } from 'lucide-react';
import { openCommandPalette } from '@/components/ui/CommandPalette';
import styles from './Bar.module.css';

export function SearchButton() {
  return <button type="button" className={styles.tool} onClick={openCommandPalette} aria-label="Buscar" title="Buscar (Ctrl+K)"><Search size={18} aria-hidden="true" /><span className={styles.toolText}>Buscar</span></button>;
}
