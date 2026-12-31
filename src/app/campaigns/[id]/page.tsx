import Link from 'next/link';
import { redirect } from 'next/navigation';
import { campaignDashboardService } from '@/services/campaignDashboardService';
import { getPageAccess } from '@/lib/pageAccess';
import { CampaignHealthWidget } from '@/components/CampaignHealthWidget';
import { LocalDate } from '@/components/LocalDate';
import { ShortDate } from '@/components/ShortDate';
import { TypeLabel } from '@/components/TypeLabel';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatMinutes } from '@/lib/minutes';
import { plural } from '@/lib/plural';
import { HISTORY_ACTION_LABELS } from '@/types';
import styles from './page.module.css';

export default async function CampaignDashboardPage({ params }: { params: { id: string } }) {
  const access = await getPageAccess(params.id);
  if (access.role === 'PLAYER') redirect(`/campaigns/${params.id}/jogador`);
  const { fileCount, clueCount, recent, last, party, session, encounter, hypotheses, players, unlinked, hiddenClues, health } = await campaignDashboardService.get(params.id);
  const base = `/campaigns/${params.id}`;
  const warnings = [
    { label: plural(unlinked, 'arquivo sem ligação', 'arquivos sem ligação'), count: unlinked, href: `${base}/arquivos?ligacao=nenhuma` },
    { label: plural(hiddenClues, 'pista que nenhum jogador viu', 'pistas que nenhum jogador viu'), count: hiddenClues, href: `${base}/arquivos?tipo=CLUE&acesso=mestre` }
  ].filter((item) => item.count > 0);

  return (
    <div>
      <PageHeader title="Painel" actions={<>
        <ButtonLink className={styles.wide} href={`${base}/sessoes?nova=1`}>Nova sessão</ButtonLink>
        <ButtonLink variant="primary" href={`${base}/sala${session ? `?plano=${session.id}` : ''}`}>Abrir mesa</ButtonLink>
      </>} />

      <div className={styles.grid}>
        <div className={styles.main}>
          <section className={styles.box} aria-labelledby="next-session-title">
            <h2 id="next-session-title">{session ? <Link href={`${base}/sessoes?plano=${session.id}` as never}>Próxima sessão: {session.name}</Link> : 'Próxima sessão'} <span>{session ? session.date ? <LocalDate iso={session.date.toISOString()} /> : 'sem data' : ''}</span></h2>
            {session ? (
              <dl className={styles.cells}>
                <div><dt>Preparo</dt><dd className={session.checklist.total && session.checklist.done === session.checklist.total ? styles.good : session.checklist.total ? styles.warn : ''}>{session.checklist.total ? `${session.checklist.done} de ${plural(session.checklist.total, 'item', 'itens')}` : 'sem lista'}</dd></div>
                <div><dt>Pauta</dt><dd>{session.agenda.scenes ? `${plural(session.agenda.scenes, 'cena', 'cenas')}${session.agenda.minutes ? `, ${formatMinutes(session.agenda.minutes)}` : ''}` : 'sem cenas'}</dd></div>
                <div><dt>Arquivos ligados</dt><dd>{session.files.total ? `${session.files.total}${session.files.clues ? `, sendo ${plural(session.files.clues, 'pista', 'pistas')}` : ''}` : 'nenhum'}</dd></div>
                <div><dt>Combate</dt><dd className={encounter ? styles.good : ''}>{encounter ? `${encounter.active ? 'em andamento' : '1 pronto'}, ${plural(encounter.participants, 'participante', 'participantes')}` : 'nenhum pronto'}</dd></div>
              </dl>
            ) : <p className={styles.empty}>Nenhuma sessão planejada. <Link href={`${base}/sessoes?nova=1` as never}>Planejar a próxima</Link></p>}
          </section>

          {last && (last.summary || last.pending.length > 0) && <section className={styles.box} aria-labelledby="last-title">
            <h2 id="last-title">Onde paramos <Link href={`${base}/sessoes?plano=${last.id}` as never}>{last.name}</Link></h2>
            {last.summary && <p className={styles.recap}>{last.summary}</p>}
            {last.pending.length > 0 && <p className={styles.empty}>Ficou pendente: {last.pending.slice(0, 6).join('; ')}{last.pending.length > 6 && ` e mais ${last.pending.length - 6}`}</p>}
          </section>}

          <section className={styles.box} aria-labelledby="recent-title">
            <h2 id="recent-title">Alterações recentes <Link href={`${base}/arquivos` as never}>Ver a Biblioteca</Link></h2>
            {recent.length === 0
              ? <p className={styles.empty}>Nada criado ainda. <Link href={`${base}/arquivos?novo=1` as never}>Criar o primeiro arquivo</Link></p>
              : (
                <table className={styles.table}>
                  <thead><tr><th scope="col">Arquivo</th><th scope="col" className={styles.type}>Tipo</th><th scope="col" className={styles.change}>O que mudou</th><th scope="col" className={styles.when}>Quando</th></tr></thead>
                  <tbody>{recent.map(({ id, file, action, summary, createdAt }) => (
                    <tr key={id}>
                      <td><Link href={`${base}/arquivos/${file.id}` as never}>{file.name}</Link></td>
                      <td className={styles.type}><TypeLabel type={file.type} /></td>
                      <td className={styles.change}>{HISTORY_ACTION_LABELS[action] ?? action}{summary && action !== 'created' ? `: ${summary}` : ''}</td>
                      <td className={styles.when}><ShortDate iso={createdAt.toISOString()} /></td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
          </section>
        </div>

        <div className={styles.side}>
          <section className={styles.box} aria-labelledby="attention-title">
            <h2 id="attention-title">Precisa de atenção</h2>
            {warnings.map((item) => <Link key={item.href} className={styles.row} href={item.href as never}>{item.label}<b className={styles.warn}>Ver</b></Link>)}
            <CampaignHealthWidget campaignId={params.id} health={health} />
          </section>

          {party.length > 0 && <section className={styles.box} aria-labelledby="party-title">
            <h2 id="party-title">Grupo <Link href={`${base}/arquivos?tipo=CHARACTER` as never}>Ver as fichas</Link></h2>
            {party.map(({ id, name, life }) => <Link key={id} className={styles.row} href={`${base}/arquivos/${id}` as never}>{name}<b className={life.current === null ? '' : life.current === 0 ? styles.bad : life.max && life.current / life.max <= 0.5 ? styles.warn : styles.good}>{life.current === null ? 'vida não definida' : `${life.current}${life.max === null ? '' : `/${life.max}`} de vida`}</b></Link>)}
          </section>}

          <section className={styles.box} aria-labelledby="hypotheses-title">
            <h2 id="hypotheses-title">Hipóteses abertas <Link href={`${base}/investigacao` as never}>Abrir o quadro</Link></h2>
            {hypotheses.length === 0 && <p className={styles.empty}>Nenhuma em aberto. Crie hipóteses no quadro para pesar as provas.</p>}
            {hypotheses.map((item) => (
              <div key={item.id} className={styles.hypothesis}>
                <b>{item.title}</b>
                {item.support + item.contradict > 0 && <span className={styles.evidence} aria-hidden="true">{Array.from({ length: item.support }, (_, index) => <i key={`s${index}`} />)}{Array.from({ length: item.contradict }, (_, index) => <i key={`c${index}`} className={styles.against} />)}</span>}
                <span className={styles.balance}><span className={styles.good}>{item.support} a favor</span><span className={styles.bad}>{item.contradict} contra</span></span>
              </div>
            ))}
          </section>

          <section className={styles.box} aria-labelledby="players-title">
            <h2 id="players-title">Acesso dos jogadores <Link href={`${base}/modo-jogador` as never}>Ajustar</Link></h2>
            {players.length === 0
              ? <p className={styles.empty}>Nenhum jogador na campanha. <Link href={`${base}/convites` as never}>Convidar</Link></p>
              : (
                <table className={styles.table}>
                  <thead><tr><th scope="col">Jogador</th><th scope="col">Arquivos</th><th scope="col">Pistas</th></tr></thead>
                  <tbody>{players.map((player) => <tr key={player.id}><td><b>{player.tag}</b> {player.name}</td><td>{player.files} de {fileCount}</td><td>{player.clues} de {clueCount}</td></tr>)}</tbody>
                </table>
              )}
          </section>
        </div>
      </div>
    </div>
  );
}
