import { redirect } from 'next/navigation';
import { getPageAccess } from '@/lib/pageAccess';
import { SessionCommandCenter } from '@/components/SessionCommandCenter';

export default async function SessionRoomPage({ params, searchParams }: { params: { id: string }; searchParams: { plano?: string | string[] } }) {
  const access = await getPageAccess(params.id);
  if (access.role !== 'OWNER') redirect(`/campaigns/${params.id}/jogador`);
  return <SessionCommandCenter campaignId={params.id} initialPlanId={typeof searchParams.plano === 'string' ? searchParams.plano : undefined} />;
}
