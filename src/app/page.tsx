import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { campaignService } from '@/services/campaignService';
import { SessionControls } from '@/components/SessionControls';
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
    <main className={styles.page}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>RPG Campaign Studio</span>
          <h1 className={styles.title}>Suas campanhas</h1>
          <p className={styles.subtitle}>
            As mesas que você mestra e aquelas em que joga.
          </p>
        </div>
        <div className={styles.actions}>
          <SessionControls userName={user.name} />
          <Link href="/convites" className={styles.invitesLink}>Convites recebidos</Link>
          <Link href="/campaigns/new" className={styles.newButton}>
          <Plus size={16} />
            Nova campanha
          </Link>
        </div>
      </div>

      {campaigns.length === 0 ? (
        <div className={styles.emptyState}>
          <h3>Nenhuma campanha ainda</h3>
          <p>Crie uma campanha para mestrar ou abra seus convites para entrar na mesa de alguém.</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {campaigns.map((campaign) => (
            <Link key={campaign.id} href={`/campaigns/${campaign.id}` as never} className={styles.card}>
              <span className={styles.systemBadge}>{SYSTEM_LABELS[campaign.system]}</span>
              <div className={styles.cardName}>{campaign.name}</div>
              {campaign.description && (
                <div className={styles.cardDescription}>{campaign.description}</div>
              )}
              <div className={styles.cardMeta}>
                <span>{campaign.role === 'OWNER' ? 'Mestre' : 'Jogador'}</span>
                {campaign._count && <><span>{campaign._count.files} {campaign._count.files === 1 ? 'arquivo' : 'arquivos'}</span><span>{campaign._count.sessions} {campaign._count.sessions === 1 ? 'sessão' : 'sessões'}</span></>}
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
  );
}
