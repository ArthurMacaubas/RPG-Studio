import { redirect } from 'next/navigation';
import { getPageAccess } from '@/lib/pageAccess';
import { PlayerInvestigationBoard } from '@/components/PlayerInvestigationBoard';

export default async function PlayerInvestigationPage({ params }: { params: { id: string } }) {
  const access = await getPageAccess(params.id);
  if (access.role === 'OWNER') redirect(`/campaigns/${params.id}/investigacao`);
  return <PlayerInvestigationBoard campaignId={params.id} />;
}
