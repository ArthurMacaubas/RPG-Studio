'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import styles from './Bar.module.css';

export function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  const label = `Ativar tema ${theme === 'dark' ? 'claro' : 'escuro'}`;
  return <button type="button" className={`${styles.tool} ${styles.toolIcon}`} onClick={toggleTheme} aria-label={label} title={label}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>;
}
