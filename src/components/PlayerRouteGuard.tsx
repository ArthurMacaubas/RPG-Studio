'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { playerRedirect } from '@/lib/campaignNavigation';

/** Evita que o jogador caia em telas do Mestre. A autorização continua sendo feita no servidor. */
export function PlayerRouteGuard({ campaignId, children }: { campaignId: string; children: ReactNode }) {
  const router = useRouter();
  const target = playerRedirect(usePathname() ?? '', campaignId);

  useEffect(() => {
    if (target) router.replace(target as never);
  }, [router, target]);

  return target ? null : <>{children}</>;
}
