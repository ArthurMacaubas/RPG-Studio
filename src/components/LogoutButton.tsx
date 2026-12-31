'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authApi } from '@/lib/api';

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setLeaving(true);
    try {
      await authApi.logout();
      router.push('/login' as never);
      router.refresh();
    } finally {
      setLeaving(false);
    }
  }

  return <button type="button" className={className} onClick={() => void logout()} disabled={leaving}>{leaving ? 'Saindo...' : 'Sair'}</button>;
}
