'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import styles from './Button.module.css';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconOnly?: boolean;
}

export function Button({ variant = 'primary', size = 'md', loading = false, icon, iconOnly = false, children, className = '', disabled, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${iconOnly ? styles.iconOnly : ''} ${className}`}
    >
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      {!loading && icon}
      {children}
    </button>
  );
}

/** Link com cara de botão, para ações que levam a outra tela. */
export function ButtonLink({ href, variant = 'secondary', size = 'md', className = '', children }: { href: string; variant?: ButtonVariant; size?: ButtonSize; className?: string; children: ReactNode }) {
  return <Link href={href as never} className={`${styles.button} ${styles[variant]} ${styles[size]} ${className}`}>{children}</Link>;
}
