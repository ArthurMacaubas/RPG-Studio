import { redirect } from 'next/navigation';
import { getCampaignAccess } from '@/lib/access';
import { libraryHref } from '@/lib/campaignNavigation';
import SessionPlanningPanel from './SessionPlanningPanel';

export default async function SessoesPage({ params, searchParams }: { params: { id: string }; searchParams: { plano?: string | string[] } }) {
  const access = await getCampaignAccess(params.id);
  if (access.role !== 'OWNER') redirect(libraryHref(params.id, 'SESSION'));
  const requested = typeof searchParams.plano === 'string' ? searchParams.plano : undefined;
  return <SessionPlanningPanel campaignId={params.id} initialPlanId={requested} />;
}
