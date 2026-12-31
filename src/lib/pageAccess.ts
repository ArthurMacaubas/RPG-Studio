import { notFound, redirect } from 'next/navigation';
import { getCampaignAccess } from '@/lib/access';
import { withNext } from '@/lib/safeNextPath';

/** Acesso à campanha para páginas: sem login vai para a entrada; sem permissão, página não encontrada. */
export async function getPageAccess(campaignId: string) {
  return getCampaignAccess(campaignId).catch((error: { status?: number }) => {
    if (error.status === 401) redirect(withNext('/login', `/campaigns/${campaignId}`) as never);
    if (error.status === 403 || error.status === 404) notFound();
    throw error;
  });
}
