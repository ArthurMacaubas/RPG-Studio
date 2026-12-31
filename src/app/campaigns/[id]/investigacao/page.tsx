import { redirect } from 'next/navigation';
import { getPageAccess } from '@/lib/pageAccess';
import InvestigationBoardEditor from './InvestigationBoardEditor';

export default async function InvestigationBoardPage({ params }: { params: { id: string } }) {
  const access = await getPageAccess(params.id);
  if (access.role === 'PLAYER') redirect(`/campaigns/${params.id}/jogador/investigacao`);
  return <InvestigationBoardEditor />;
}
