import { notFound } from 'next/navigation';
import { campaignService } from '@/services/campaignService';
import { getPageAccess } from '@/lib/pageAccess';
import { CampaignBar } from '@/components/CampaignBar';
import { PlayerRouteGuard } from '@/components/PlayerRouteGuard';
import { SectionTabs } from '@/components/SectionTabs';
import styles from './layout.module.css';

export default async function CampaignLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: { id: string };
}) {
  const access = await getPageAccess(params.id);
  const campaign = await campaignService.get(params.id);
  if (!campaign) notFound();

  return (
    <>
      <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
      <CampaignBar campaignId={campaign.id} campaignName={campaign.name} role={access.role} favoriteFolders={campaign.favoriteFolders} />
      <main className={styles.workspace} id="conteudo" tabIndex={-1}>
        {access.role === 'OWNER' ? <><SectionTabs campaignId={campaign.id} />{children}</> : <PlayerRouteGuard campaignId={campaign.id}>{children}</PlayerRouteGuard>}
      </main>
    </>
  );
}
