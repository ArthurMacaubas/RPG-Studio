import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { AppBar } from '@/components/AppBar';
import { DungeonPlan } from '@/components/DungeonPlan';
import { getCurrentUser } from '@/lib/auth';
import { generatePlan } from '@/lib/dungeonPlan';
import { plural } from '@/lib/plural';
import { campaignService } from '@/services/campaignService';
import { SYSTEM_LABELS } from '@/types';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

async function getHomeData() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const all = await campaignService.list({ includeArchived: true });
  return {
    user,
    campaigns: all.filter((campaign) => !campaign.isArchived),
    archived: all.filter((campaign) => campaign.isArchived && campaign.role === 'OWNER')
  };
}

export default async function HomePage() {
  const { user, campaigns, archived } = await getHomeData();

  return (
    <>
      <AppBar userName={user.name} />
      <main className={styles.page}>
        <div className={styles.header}>
          <h1>Suas campanhas</h1>
          <Link href="/campaigns/new" className={styles.newButton}><Plus size={18} aria-hidden="true" />Nova campanha</Link>
        </div>

        {campaigns.length === 0 ? (
          <div className={styles.emptyState}>
            <DungeonPlan plan={generatePlan(user.name, 6, 2)} id="vazio" className={styles.emptyPlan} />
            <div className={styles.emptyCopy}>
              <h2>Nenhuma campanha ainda</h2>
              <p>Crie uma campanha para mestrar ou abra seus <Link href="/convites">convites</Link> para entrar na mesa de alguém.</p>
            </div>
          </div>
        ) : (
          <div className={styles.grid}>
            {campaigns.map((campaign, index) => (
              <Link key={campaign.id} href={`/campaigns/${campaign.id}` as never} className={`${styles.card} ${index === 0 ? styles.cardLatest : ''}`}>
                <DungeonPlan plan={generatePlan(campaign.name, index === 0 ? 4 : 3, 2)} id={`capa-${campaign.id}`} className={styles.cover} />
                <div className={styles.cardBody}>
                  <h2 className={styles.cardName}>{campaign.name}</h2>
                  {campaign.description && <p className={styles.cardDescription}>{campaign.description}</p>}
                  <dl className={styles.cardMeta}>
                    <div><dt>Você é</dt><dd>{campaign.role === 'OWNER' ? 'Mestre' : 'Jogador'}</dd></div>
                    <div><dt>Sistema</dt><dd>{SYSTEM_LABELS[campaign.system]}</dd></div>
                    {campaign._count && <div><dt>Conteúdo</dt><dd>{plural(campaign._count.files, 'arquivo', 'arquivos')}, {plural(campaign._count.sessions, 'sessão', 'sessões')}</dd></div>}
                  </dl>
                </div>
              </Link>
            ))}
          </div>
        )}

        {archived.length > 0 && (
          <details className={styles.archived}>
            <summary>Campanhas arquivadas ({archived.length})</summary>
            <ul>
              {archived.map((campaign) => (
                <li key={campaign.id}><Link href={`/campaigns/${campaign.id}/configuracoes` as never}>{campaign.name}</Link></li>
              ))}
            </ul>
          </details>
        )}
      </main>
    </>
  );
}
