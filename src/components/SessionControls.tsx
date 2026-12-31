'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authApi } from '@/lib/api';
import styles from './SessionControls.module.css';

export function SessionControls({ userName }: { userName: string }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function logout() {
    setSubmitting(true);
    try {
      await authApi.logout();
      router.push('/login' as never);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return <div className={styles.controls}><Link href={'/conta' as never} className={styles.user} title="Nome e senha">{userName}</Link><button type="button" onClick={() => void logout()} disabled={submitting}>{submitting ? 'Saindo...' : 'Sair'}</button></div>;
}
