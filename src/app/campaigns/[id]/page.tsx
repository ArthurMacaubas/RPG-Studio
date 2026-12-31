import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { campaignDashboardService } from '@/services/campaignDashboardService';
import { getPageAccess } from '@/lib/pageAccess';
import { CampaignHealthWidget } from '@/components/CampaignHealthWidget';
import { CampaignMap } from '@/components/CampaignMap';
import { plural } from '@/lib/plural';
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

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{campaign.name}</h1>
        <p>{SYSTEM_LABELS[campaign.system]}</p>
      </header>

      <div className={styles.grid}>
        <div>
          <CampaignMap campaignId={campaign.id} counts={Object.fromEntries(byType.map((item) => [item.type, item._count._all]))} />
          <div className={styles.mapFooter}>
            <Link href={`${base}/arquivos` as never} className={styles.link}>{fileCount === 0 ? 'Abrir a Biblioteca' : `Ver ${plural(fileCount, 'arquivo', 'arquivos')} na Biblioteca`}</Link>
            <Link href={`${base}/arquivos?novo=1` as never} className={styles.link}>Novo arquivo</Link>
          </div>
        </div>

        <div className={styles.side}>
          <section className={styles.nextSession} aria-labelledby="next-session-title">
            <div>
              <h2 id="next-session-title">Próxima sessão</h2>
              <p className={styles.sessionName}>{nextSession?.name ?? 'Nenhuma planejada'}</p>
              <p className={styles.sessionDate}>{nextSession ? (nextSession.date ? <LocalDate iso={nextSession.date.toISOString()} /> : 'Sem data definida') : 'Prepare objetivos e roteiro para tê-los à mão durante o jogo.'}</p>
            </div>
            <div className={styles.quickActions}>
              {nextSession
                ? <><Link href={`${base}/sala?plano=${nextSession.id}` as never} className={styles.quickAction}>Jogar</Link><Link href={`${base}/sessoes?plano=${nextSession.id}` as never} className={styles.quickAction}>Preparar</Link></>
                : <Link href={`${base}/sessoes` as never} className={styles.quickAction}>Planejar sessão</Link>}
            </div>
          </section>

          <section className={styles.recent} aria-labelledby="recent-title">
            <h2 id="recent-title">Últimas alterações</h2>
            {recentFiles.length === 0
              ? <div className={styles.emptyRow}>Nenhum arquivo criado ainda.</div>
              : recentFiles.map((file) => (
                <Link key={file.id} href={`${base}/arquivos/${file.id}` as never} className={styles.fileRow}>
                  <FileTypeIcon type={file.type} size={16} />
                  <span className={styles.fileRowName}>{file.name}</span>
                  <span className={styles.fileRowType}>{FILE_TYPE_LABELS[file.type]}</span>
                </Link>
              ))}
          </section>
        </div>
      </div>

      <CampaignHealthWidget campaignId={campaign.id} health={health} />
    </div>
  );
}
