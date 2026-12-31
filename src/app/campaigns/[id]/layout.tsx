import { notFound } from 'next/navigation';
import { campaignService } from '@/services/campaignService';
import { getCampaignAccess } from '@/lib/access';
import { Sidebar } from '@/components/Sidebar';
import { PlayerRouteGuard } from '@/components/PlayerRouteGuard';
import { SectionTabs } from '@/components/SectionTabs';
import { CampaignHeader } from '@/components/CampaignHeader';
import styles from './layout.module.css';

export default async function CampaignLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: { id: string };
}) {
  const [campaign, access] = await Promise.all([campaignService.get(params.id), getCampaignAccess(params.id)]);

  if (!campaign) notFound();

  return (
    <div className={styles.shell}>
      <Sidebar campaignId={campaign.id} campaignName={campaign.name} role={access.role} favoriteFolders={campaign.favoriteFolders} />
      <div className={styles.content}>
        <CampaignHeader campaignId={campaign.id} campaignName={campaign.name} role={access.role} />
        <div className={styles.workspace}>
          {access.role === 'OWNER' ? <><SectionTabs campaignId={campaign.id} />{children}</> : <PlayerRouteGuard campaignId={campaign.id}>{children}</PlayerRouteGuard>}
        </div>
      </div>
    </div>
  );
}
