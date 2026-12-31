import { redirect } from 'next/navigation';
import { CampaignSelector } from '@/components/CampaignSelector';
import { getCurrentUser } from '@/lib/auth';
import { campaignService } from '@/services/campaignService';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const all = await campaignService.home();
  return (
    <CampaignSelector
      userName={user.name}
      campaigns={all.filter((campaign) => !campaign.isArchived)}
      archived={all.filter((campaign) => campaign.isArchived && campaign.role === 'OWNER').map(({ id, name }) => ({ id, name }))}
    />
  );
}
