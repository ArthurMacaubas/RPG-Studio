'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useAction } from '@/hooks/useAction';
import { invitesApi } from '@/lib/api';

export function LeaveCampaignButton({ campaignId, campaignName }: { campaignId: string; campaignName: string }) {
  const router = useRouter();
  const run = useAction();
  const confirm = useConfirm();

  async function leave() {
    if (!(await confirm({ title: `Sair de “${campaignName}”?`, message: 'Você perde o acesso à campanha, e a sua ficha fica com o Mestre. Para voltar, é preciso um novo convite.', confirmLabel: 'Sair da campanha' }))) return;
    if (!(await run(() => invitesApi.leave(campaignId), 'Não foi possível sair', 'Você saiu da campanha'))) return;
    router.replace('/');
    router.refresh();
  }

  return <div><Button variant="ghost" size="sm" onClick={() => void leave()}>Sair da campanha</Button></div>;
}
