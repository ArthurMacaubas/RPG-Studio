import type { ReactNode } from 'react';
import styles from './PageHeader.module.css';

/** Cabeçalho único de todas as telas da campanha. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <header className={styles.header}>
    <div className={styles.copy}>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className={styles.actions}>{actions}</div>}
  </header>;
}
