import type { ReactNode } from 'react';
import { BrandMark } from '@/components/BrandMark';
import styles from './StatusPage.module.css';

export function StatusPage({ title, message, children }: { title: string; message: string; children: ReactNode }) {
  return <main className={styles.page}><BrandMark size={72} /><h1>{title}</h1><p>{message}</p><div className={styles.actions}>{children}</div></main>;
}
