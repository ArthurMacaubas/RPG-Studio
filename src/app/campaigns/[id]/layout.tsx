import { notFound } from 'next/navigation';
import { CampaignShell } from '@/components/CampaignShell';
import { PlayerRouteGuard } from '@/components/PlayerRouteGuard';
import { resolveCover } from '@/lib/cover';
import { getPageAccess } from '@/lib/pageAccess';
import { campaignService } from '@/services/campaignService';
import { campaignShellService } from '@/services/campaignShellService';
import styles from './layout.module.css';

export default async function CampaignLayout({ children, params }: { children: React.ReactNode; params: { id: string } }) {
  const access = await getPageAccess(params.id);
  const isOwner = access.role === 'OWNER';
  const [campaign, counts] = await Promise.all([campaignService.get(params.id), isOwner ? campaignShellService.counts(params.id) : null]);
  if (!campaign) notFound();
  const { thumb, focus, hues } = resolveCover(campaign.coverImage, campaign.id);

  return (
    <>
      {/* Na raiz do documento, para que janelas e avisos também usem a cor da campanha. */}
      <style>{`html:root{--hb:${hues[0]};--ha:${hues[1]}}`}</style>
      <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
      <CampaignShell campaignId={campaign.id} campaignName={campaign.name} system={campaign.system} cover={{ thumb, focus }} role={access.role} favoriteFolders={campaign.favoriteFolders} initialCounts={counts}>
        <main className={styles.workspace} id="conteudo" tabIndex={-1}>
          {isOwner ? children : <PlayerRouteGuard campaignId={campaign.id}>{children}</PlayerRouteGuard>}
        </main>
      </CampaignShell>
    </>
  );
}
