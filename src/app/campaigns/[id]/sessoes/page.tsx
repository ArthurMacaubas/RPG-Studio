import { redirect } from 'next/navigation';
import { getPageAccess } from '@/lib/pageAccess';
import { libraryHref } from '@/lib/campaignNavigation';
import SessionPlanningPanel from './SessionPlanningPanel';

export default async function SessoesPage({ params, searchParams }: { params: { id: string }; searchParams: { plano?: string | string[]; nova?: string | string[] } }) {
  const access = await getPageAccess(params.id);
  if (access.role !== 'OWNER') redirect(libraryHref(params.id, 'SESSION'));
  const requested = typeof searchParams.plano === 'string' ? searchParams.plano : undefined;
  return <SessionPlanningPanel campaignId={params.id} initialPlanId={requested} startNew={searchParams.nova === '1'} />;
}
