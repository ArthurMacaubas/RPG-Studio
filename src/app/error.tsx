'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { StatusPage } from '@/components/StatusPage';
import { Button } from '@/components/ui/Button';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <StatusPage title="Algo deu errado" message="Não conseguimos abrir esta tela. Seus dados salvos continuam guardados.">
    <Button onClick={reset}>Tentar de novo</Button>
    <Link href="/">Ver minhas campanhas</Link>
  </StatusPage>;
}
