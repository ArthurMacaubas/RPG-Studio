import type { ReactNode } from 'react';
import styles from './StatusPage.module.css';

export function StatusPage({ title, message, children }: { title: string; message: string; children: ReactNode }) {
  return <main className={styles.page}><section className={styles.card}><h1>{title}</h1><p>{message}</p><div className={styles.actions}>{children}</div></section></main>;
}
