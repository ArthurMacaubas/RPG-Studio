'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { auditApi, filesApi, SAVED, sessionPlansApi, type AuditEventItem } from '@/lib/api';
import type { CampaignFile, ChecklistItem, SessionPlanning } from '@/types';
import { countDone, pickInitialSession, sceneClock, spentSeconds, toggleItem, toggleScene, type SessionChoice } from '@/lib/sessionRoom';
import { describeAudit } from '@/lib/auditText';
import { audienceOf, type FileAudience } from '@/lib/fileAccess';
import { formatMinutes } from '@/lib/minutes';
import { PageSkeleton } from '@/components/PageSkeleton';
import { PlayerChips, useFileAudience, usePlayers } from '@/components/PlayerAccess';
import { StatusItems } from '@/components/StatusBar';
import { TypeLabel } from '@/components/TypeLabel';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { useAutosave } from '@/hooks/useAutosave';
import { useShortcuts } from '@/hooks/useShortcuts';
import { useTableTimer } from '@/hooks/useTableTimer';
import { PartyPanel } from '@/components/PartyPanel';
import { RollList } from '@/components/Rolls';
import { useTable } from '@/components/TableProvider';
import { CombatEncounterPanel } from '@/components/CombatEncounterPanel';
import styles from './SessionCommandCenter.module.css';

type PlanListKey = 'objectives' | 'agenda' | 'checklist';
const LOG_LIMIT = 24;

function checklistOf(file: CampaignFile | null): ChecklistItem[] {
  if (!file || typeof file.data !== 'object' || file.data === null) return [];
  const checklist = (file.data as { checklist?: unknown }).checklist;
  if (!Array.isArray(checklist)) return [];
  return checklist.filter((item): item is ChecklistItem => typeof item === 'object' && item !== null && typeof (item as ChecklistItem).label === 'string' && typeof (item as ChecklistItem).done === 'boolean');
}

function formatElapsed(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

const inMinutes = (seconds: number) => Math.floor(seconds / 60);

export function SessionCommandCenter({ campaignId, initialPlanId }: { campaignId: string; initialPlanId?: string }) {
  const [sessions, setSessions] = useState<CampaignFile[]>([]);
  const [plans, setPlans] = useState<SessionPlanning[]>([]);
  const [choice, setChoice] = useState<SessionChoice | null>(null);
  const [files, setFiles] = useState<CampaignFile[]>([]);
  const [activity, setActivity] = useState<AuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const confirm = useConfirm();
  const { setTrayOpen } = useTable();
  // Marcações rápidas partem sempre do estado mais recente e são gravadas em ordem.
  const latest = useRef<{ plans: SessionPlanning[]; sessions: CampaignFile[] }>({ plans: [], sessions: [] });
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const loadActivity = useCallback(() => auditApi.list(campaignId, LOG_LIMIT * 2).then((events) => setActivity(events.filter((event) => event.action !== 'COMBAT_PARTICIPANT_UPDATED').slice(0, LOG_LIMIT))), [campaignId]);

  const load = useCallback(async () => {
    try {
      const [sessionPlans, sessionFiles, allFiles] = await Promise.all([
        sessionPlansApi.list(campaignId),
        filesApi.list(campaignId, { scope: 'active', type: 'SESSION', sort: 'updatedAt', direction: 'desc', withData: true }),
        filesApi.list(campaignId, { scope: 'active', sort: 'name', direction: 'asc' }),
        loadActivity()
      ]);
      latest.current = { plans: sessionPlans, sessions: sessionFiles };
      setPlans(sessionPlans);
      setSessions(sessionFiles);
      setFiles(allFiles);
      setChoice((current) => {
        const stillThere = current && (current.kind === 'plan' ? sessionPlans : sessionFiles).some((item) => item.id === current.id);
        return stillThere ? current : pickInitialSession(sessionPlans, sessionFiles, initialPlanId);
      });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível carregar a sessão', message: error instanceof Error ? error.message : 'Tente recarregar.' });
    } finally {
      setLoading(false);
    }
  }, [campaignId, initialPlanId, loadActivity, toast]);

  useEffect(() => { void load(); }, [load]);

  // O registro acompanha o que acontece na mesa. O servidor anota depois de responder, daí a espera.
  useEffect(() => {
    let timer = 0;
    const onSaved = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { loadActivity().catch(() => undefined); }, 900);
    };
    window.addEventListener(SAVED, onSaved);
    return () => { window.clearTimeout(timer); window.removeEventListener(SAVED, onSaved); };
  }, [loadActivity]);

  const plan = useMemo(() => choice?.kind === 'plan' ? plans.find((item) => item.id === choice.id) ?? null : null, [choice, plans]);
  const file = useMemo(() => choice?.kind === 'file' ? sessions.find((item) => item.id === choice.id) ?? null : null, [choice, sessions]);
  // Um relógio por sessão: a próxima mesa não começa com o tempo da anterior.
  const { elapsed, running, toggle: toggleTimer, reset: resetTimer } = useTableTimer(choice?.id ?? campaignId, spentSeconds(plan?.agenda ?? []));
  const clock = sceneClock(plan?.agenda ?? [], elapsed);

  function enqueueSave(save: () => Promise<unknown>) {
    saveQueue.current = saveQueue.current.then(save).then(() => undefined).catch(async (error: unknown) => {
      toast({ tone: 'error', title: 'Marcação não salva', message: error instanceof Error ? error.message : 'Tente novamente.' });
      await load();
    });
  }

  function patchPlan(planId: string, patch: Partial<Pick<SessionPlanning, PlanListKey | 'status' | 'postSummary'>>, save = true) {
    latest.current.plans = latest.current.plans.map((item) => item.id === planId ? { ...item, ...patch } : item);
    setPlans(latest.current.plans);
    if (save) enqueueSave(() => sessionPlansApi.update(planId, patch));
  }

  function togglePlanItem(planId: string, key: PlanListKey, index: number) {
    const current = latest.current.plans.find((item) => item.id === planId);
    if (!current) return;
    patchPlan(planId, { [key]: key === 'agenda' ? toggleScene(current.agenda, index, elapsed) : toggleItem(current[key], index) });
  }

  function toggleFileItem(fileId: string, index: number) {
    const current = latest.current.sessions.find((item) => item.id === fileId);
    if (!current) return;
    const data = { ...(current.data ?? {}), checklist: toggleItem(checklistOf(current), index) };
    latest.current.sessions = latest.current.sessions.map((item) => item.id === fileId ? { ...item, data } : item);
    setSessions(latest.current.sessions);
    enqueueSave(() => filesApi.update(fileId, { dataPatch: { checklist: data.checklist } }));
  }

  const nextScene = () => { if (plan && clock.current >= 0) togglePlanItem(plan.id, 'agenda', clock.current); };

  async function restart() {
    if (elapsed > 0 && !(await confirm({ title: 'Zerar o relógio?', message: 'O tempo desta mesa e o de cada cena voltam para zero.', confirmLabel: 'Zerar relógio' }))) return;
    resetTimer();
    const current = latest.current.plans.find((item) => item.id === plan?.id);
    if (current?.agenda.some((scene) => scene.seconds)) patchPlan(current.id, { agenda: current.agenda.map(({ seconds: _spent, ...scene }) => scene) });
  }

  async function finish() {
    if (!plan || !(await confirm({ title: 'Encerrar a sessão?', message: 'O relógio para e a sessão fica como concluída. Você ainda pode editar tudo depois.', confirmLabel: 'Encerrar sessão', danger: false }))) return;
    if (running) toggleTimer();
    patchPlan(plan.id, { status: 'COMPLETED' });
    toast({ tone: 'success', title: 'Sessão encerrada' });
  }

  useShortcuts({ ' ': nextScene, p: toggleTimer });

  if (loading) return <PageSkeleton />;

  const name = plan?.name ?? file?.name;
  const checklist = plan ? plan.checklist : checklistOf(file);
  const linkedIds = new Set(plan?.files.map((item) => item.id));

  return (
    <div>
      <PageHeader title={name ?? 'Mesa'} parent={{ label: 'Sessões', href: `/campaigns/${campaignId}/sessoes${plan ? `?plano=${plan.id}` : ''}` }} actions={<>
        {plans.length + sessions.length > 1 && (
          <select className={styles.picker} aria-label="Sessão na mesa" value={choice ? `${choice.kind}:${choice.id}` : ''} onChange={(event) => {
            const [kind, id] = event.target.value.split(':');
            if (id) setChoice({ kind: kind === 'plan' ? 'plan' : 'file', id });
          }}>
            {plans.length > 0 && <optgroup label="Planejamentos">{plans.map((item) => <option key={item.id} value={`plan:${item.id}`}>{item.name}{item.status === 'COMPLETED' ? ' (concluída)' : ''}</option>)}</optgroup>}
            {sessions.length > 0 && <optgroup label="Arquivos de sessão">{sessions.map((item) => <option key={item.id} value={`file:${item.id}`}>{item.name}</option>)}</optgroup>}
          </select>
        )}
        {plan && plan.status !== 'COMPLETED' && <Button className={styles.wide} variant="secondary" onClick={() => void finish()}>Encerrar</Button>}
        <Button variant={running ? 'secondary' : 'primary'} onClick={toggleTimer}>{running ? 'Pausar' : elapsed ? 'Continuar' : 'Iniciar'} <kbd>P</kbd></Button>
      </>} />

      <div className={styles.grid}>
        <div className={styles.column}>
          <section className={`${styles.box} ${styles.clock}`} aria-label="Tempo de mesa">
            <h2>Tempo de mesa <button type="button" onClick={() => void restart()} disabled={elapsed === 0}>Zerar</button></h2>
            <p role="timer">{formatElapsed(elapsed)}</p>
            <small className={clock.lateMinutes && clock.lateMinutes > 0 ? styles.warn : ''}>{clock.lateMinutes === null ? running ? 'Em andamento' : 'Parado' : clock.lateMinutes > 0 ? `${formatMinutes(clock.lateMinutes)} além do previsto` : `${formatMinutes(-clock.lateMinutes)} até o fim previsto da cena`}</small>
          </section>

          {plan && (
            <section className={styles.box} aria-labelledby="agenda-title">
              <h2 id="agenda-title">Pauta <span>{plan.agenda.length > 0 && `${countDone(plan.agenda)} de ${plan.agenda.length}`}</span></h2>
              {plan.agenda.length === 0 && <p className={styles.empty}>Sem cenas. <Link href={`/campaigns/${campaignId}/sessoes?plano=${plan.id}` as never}>Montar a pauta</Link></p>}
              {plan.agenda.map((scene, index) => {
                const seconds = index === clock.current ? clock.seconds : scene.seconds;
                const late = Boolean(scene.minutes && seconds && seconds > scene.minutes * 60);
                const time = [seconds ? inMinutes(seconds) : null, scene.minutes].filter((value) => value !== null && value !== undefined).join(' / ');
                return (
                  <button key={scene.id} type="button" role="checkbox" aria-checked={scene.done} className={`${styles.scene} ${index === clock.current ? styles.now : ''}`} aria-current={index === clock.current ? 'step' : undefined} onClick={() => togglePlanItem(plan.id, 'agenda', index)}>
                    <span>{index + 1}</span><b>{scene.label}</b><em className={late ? styles.warn : ''}>{time && `${time} min`}</em>
                  </button>
                );
              })}
              {clock.current >= 0 && <div className={styles.boxFoot}><Button onClick={nextScene}>{clock.current === plan.agenda.length - 1 ? 'Encerrar a última cena' : 'Próxima cena'} <kbd>Espaço</kbd></Button></div>}
            </section>
          )}

          {plan && plan.objectives.length > 0 && <Checks title="Objetivos" items={plan.objectives} onToggle={(index) => togglePlanItem(plan.id, 'objectives', index)} />}
          {checklist.length > 0 && <Checks title="Preparo" items={checklist} onToggle={(index) => plan ? togglePlanItem(plan.id, 'checklist', index) : file && toggleFileItem(file.id, index)} />}
          {!name && <section className={styles.box}><p className={styles.empty}>Nenhuma sessão preparada. <Link href={`/campaigns/${campaignId}/sessoes?nova=1` as never}>Planejar a primeira</Link></p></section>}
        </div>

        <div className={styles.column}>
          <CombatEncounterPanel campaignId={campaignId} sessionId={plan?.id} />
          {plan && <Notes key={plan.id} plan={plan} onSaved={(postSummary) => patchPlan(plan.id, { postSummary }, false)} />}
          {file && <ButtonLink href={`/campaigns/${campaignId}/arquivos/${file.id}`}>Abrir o arquivo da sessão</ButtonLink>}
        </div>

        <div className={styles.column}>
          <PartyPanel campaignId={campaignId} className={styles.box!} />
          <section className={styles.box} aria-labelledby="rolls-title">
            <h2 id="rolls-title">Rolagens <button type="button" onClick={() => setTrayOpen(true)}>Rolar dados</button></h2>
            <RollList limit={12} />
          </section>
          <Reveal campaignId={campaignId} files={files} linkedIds={linkedIds} onChanged={(id, patch) => setFiles((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item))} />
          <section className={styles.box} aria-labelledby="log-title">
            <h2 id="log-title">Registro</h2>
            {activity.length === 0 && <p className={styles.empty}>O que acontecer na mesa aparece aqui.</p>}
            <ol className={styles.log} tabIndex={0} aria-labelledby="log-title">{activity.map((event) => <li key={event.id}><time dateTime={event.createdAt} title={new Date(event.createdAt).toLocaleString('pt-BR')}>{new Date(event.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time><span>{describeAudit(event, files.find((item) => item.id === event.entityId)?.name)}</span></li>)}</ol>
          </section>
        </div>
      </div>

      <StatusItems>
        <span>{running ? 'Mesa em andamento' : 'Relógio parado'}</span>
        <span><kbd>Espaço</kbd> próxima cena</span><span><kbd>T</kbd> próximo turno</span><span><kbd>R</kbd> dados</span><span><kbd>P</kbd> pausar</span>
      </StatusItems>
    </div>
  );
}

function Checks({ title, items, onToggle }: { title: string; items: { id?: string; label: string; done: boolean }[]; onToggle: (index: number) => void }) {
  return (
    <section className={styles.box} aria-label={title}>
      <h2>{title} <span>{countDone(items)} de {items.length}</span></h2>
      {items.map((item, index) => <label key={item.id ?? index} className={`${styles.check} ${item.done ? styles.done : ''}`}><input type="checkbox" checked={item.done} onChange={() => onToggle(index)} />{item.label}</label>)}
    </section>
  );
}

/** Anotações da mesa: o mesmo texto do “Resumo pós-sessão” da preparação. */
function Notes({ plan, onSaved }: { plan: SessionPlanning; onSaved: (text: string) => void }) {
  const [text, setText] = useState(plan.postSummary ?? '');
  const { saver, status } = useAutosave<{ postSummary: string }>((patch) => sessionPlansApi.update(plan.id, patch).then(() => onSaved(patch.postSummary)));
  return (
    <section className={styles.box} aria-labelledby="notes-title">
      <h2 id="notes-title">Anotações <span role="status">{status === 'saving' ? 'Salvando' : status === 'saved' ? 'Salvo' : status === 'error' ? 'Não salvo' : ''}</span></h2>
      <textarea className={styles.notes} aria-labelledby="notes-title" maxLength={20000} rows={5} value={text} placeholder="O que aconteceu, nomes inventados na hora, promessas feitas" onChange={(event) => { setText(event.target.value); saver.queue({ postSummary: event.target.value }); }} />
    </section>
  );
}

function Reveal({ campaignId, files, linkedIds, onChanged }: { campaignId: string; files: CampaignFile[]; linkedIds: Set<string>; onChanged: (id: string, patch: Partial<CampaignFile>) => void }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLocaleLowerCase('pt-BR');
  const shown = term ? files.filter((file) => file.name.toLocaleLowerCase('pt-BR').includes(term)).slice(0, 8) : files.filter((file) => linkedIds.has(file.id));
  return (
    <section className={styles.box} aria-labelledby="reveal-title">
      <h2 id="reveal-title">Revelar <Link href={`/campaigns/${campaignId}/modo-jogador` as never}>Ver tudo</Link></h2>
      <input className={styles.revealSearch} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar outro arquivo" aria-label="Buscar arquivo para revelar" />
      {shown.length === 0 && <p className={styles.empty}>{term ? 'Nada com esse nome.' : 'Ligue arquivos à sessão para tê-los à mão aqui.'}</p>}
      {shown.map((file) => <RevealRow key={file.id} campaignId={campaignId} file={file} onChanged={(patch) => onChanged(file.id, patch)} />)}
    </section>
  );
}

function RevealRow({ campaignId, file, onChanged }: { campaignId: string; file: CampaignFile; onChanged: (patch: Partial<CampaignFile>) => void }) {
  const players = usePlayers();
  const { audience, saving, change } = useFileAudience(file.id, audienceOf(file), (next: FileAudience) => onChanged(next === 'ALL'
    ? { playerVisibility: { isVisible: true }, restrictToGrants: false }
    : { playerVisibility: { isVisible: next.length > 0 }, restrictToGrants: true, grants: next.map((userId) => ({ userId, canView: true })) }));
  const hidden = audience !== 'ALL' && audience.length === 0;
  return (
    <div className={styles.reveal}>
      <Link href={`/campaigns/${campaignId}/arquivos/${file.id}` as never}><TypeLabel type={file.type}>{file.name}</TypeLabel></Link>
      <div>
        {players.length > 0 && <PlayerChips audience={audience} disabled={saving} onChange={(next) => void change(next)} />}
        <button type="button" disabled={saving} onClick={() => void change(hidden ? 'ALL' : [])} aria-label={`${hidden ? 'Revelar para todos' : 'Ocultar'}: ${file.name}`}>{hidden ? 'Todos' : 'Ocultar'}</button>
      </div>
    </div>
  );
}
