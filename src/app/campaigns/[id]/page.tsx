import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { campaignDashboardService } from '@/services/campaignDashboardService';
import { getPageAccess } from '@/lib/pageAccess';
import { CampaignHealthWidget } from '@/components/CampaignHealthWidget';
import { libraryHref } from '@/lib/campaignNavigation';
import { FileTypeIcon } from '@/components/fileTypeIcon';
import { SYSTEM_LABELS, FILE_TYPE_LABELS } from '@/types';
import { LocalDate } from '@/components/LocalDate';
import styles from './page.module.css';

export default async function CampaignDashboardPage({ params }: { params: { id: string } }) {
  const access = await getPageAccess(params.id);
  if (access.role === 'PLAYER') redirect(`/campaigns/${params.id}/jogador`);
  const dashboard = await campaignDashboardService.get(params.id);
  if (!dashboard) notFound();
  const { campaign, fileCount, recentFiles, byType, nextSession, health } = dashboard;
  const base = `/campaigns/${campaign.id}`;
  const types = [...byType].sort((a, b) => b._count._all - a._count._all);
  const maxTypeCount = Math.max(1, ...types.map((t) => t._count._all));

  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <span className={styles.eyebrow}>{SYSTEM_LABELS[campaign.system]}</span>
        <h1 className={styles.title}>{campaign.name}</h1>
      </div>

      <section className={styles.nextSession} aria-labelledby="next-session-title">
        <div>
          <div className={styles.panelTitle}>Próxima sessão</div>
          <h2 id="next-session-title">{nextSession?.name ?? 'Nenhuma sessão planejada'}</h2>
          <p>{nextSession ? (nextSession.date ? <LocalDate iso={nextSession.date.toISOString()} /> : 'Sem data definida') : 'Prepare objetivos e roteiro para tê-los à mão durante o jogo.'}</p>
        </div>
        <div className={styles.quickActions}>
          {nextSession
            ? <><Link href={`${base}/sala?plano=${nextSession.id}` as never} className={styles.quickAction}>Jogar</Link><Link href={`${base}/sessoes?plano=${nextSession.id}` as never} className={styles.quickAction}>Preparar</Link></>
            : <Link href={`${base}/sessoes` as never} className={styles.quickAction}>Planejar sessão</Link>}
        </div>
      </section>

      <div className={styles.grid}>
        <div className={styles.stack}>
          <div className={styles.panel}>
            <div className={styles.panelTitle}>Últimas alterações <Link href={`${base}/arquivos?novo=1` as never} className={styles.panelLink}>+ Novo arquivo</Link></div>
            {recentFiles.length === 0 ? (
              <div className={styles.emptyRow}>Nenhum arquivo criado ainda.</div>
            ) : (
              recentFiles.map((file) => (
                <Link key={file.id} href={`${base}/arquivos/${file.id}` as never} className={styles.fileRow}>
                  <FileTypeIcon type={file.type} size={13} />
                  {file.name}
                  <span className={styles.fileRowType}>{FILE_TYPE_LABELS[file.type]}</span>
                </Link>
              ))
            )}
          </div>

          <div className={styles.panel}>
            <div className={styles.panelTitle}>Biblioteca <span>{fileCount} {fileCount === 1 ? 'arquivo' : 'arquivos'}</span></div>
            {types.length === 0 ? (
              <div className={styles.emptyRow}>Nenhum arquivo ainda.</div>
            ) : (
              types.map((t) => (
                <Link key={t.type} href={libraryHref(campaign.id, t.type) as never} className={styles.typeBarRow}>
                  <span className={styles.typeBarLabel}>{FILE_TYPE_LABELS[t.type]}</span>
                  <span className={styles.typeBarTrack}><span className={styles.typeBarFill} style={{ width: `${(t._count._all / maxTypeCount) * 100}%` }} /></span>
                  <span className={styles.typeBarCount}>{t._count._all}</span>
                </Link>
              ))
            )}
          </div>
        </div>

        <CampaignHealthWidget campaignId={campaign.id} health={health} />
      </div>
    </main>
  );
}
