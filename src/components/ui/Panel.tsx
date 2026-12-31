import type { HTMLAttributes, ReactNode } from 'react';
import styles from './Panel.module.css';

export function Panel({ title, action, children, className = '', ...props }: HTMLAttributes<HTMLElement> & { title?: string; action?: ReactNode }) {
  return (
    <section {...props} className={`${styles.panel} ${className}`}>
      {(title || action) && <header className={styles.header}>{title && <h2 className={styles.title}>{title}</h2>}{action}</header>}
      {children}
    </section>
  );
}
