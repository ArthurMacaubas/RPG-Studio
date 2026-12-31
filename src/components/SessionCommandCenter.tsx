'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Circle, Clock3, ExternalLink, FileText, ListChecks, NotebookPen, Pause, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { auditApi, filesApi, playerModeApi, sessionPlansApi, type AuditEventItem } from '@/lib/api';
import type { CampaignFile, ChecklistItem, SessionPlanning } from '@/types';
import { countDone, pickInitialSession, toggleItem, type SessionChoice } from '@/lib/sessionRoom';
import { libraryHref } from '@/lib/campaignNavigation';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Panel } from '@/components/ui/Panel';
import { useToast } from '@/components/ui/ToastProvider';
import { CombatEncounterPanel } from '@/components/CombatEncounterPanel';
import { PageHeader } from '@/components/ui/PageHeader';
import styles from './SessionCommandCenter.module.css';

type SessionCommandCenterProps = { campaignId: string; initialPlanId?: string };
type PlanListKey = 'objectives' | 'agenda' | 'checklist';

const PLAN_LISTS: { key: PlanListKey; title: string }[] = [
  { key: 'objectives', title: 'Objetivos' },
  { key: 'agenda', title: 'Roteiro' },
  { key: 'checklist', title: 'Checklist' }
];

function checklistOf(file: CampaignFile | null): ChecklistItem[] {
  if (!file || typeof file.data !== 'object' || file.data === null) return [];
  const checklist = (file.data as { checklist?: unknown }).checklist;
  if (!Array.isArray(checklist)) return [];
  return checklist.filter((item): item is ChecklistItem => typeof item === 'object' && item !== null && typeof (item as ChecklistItem).label === 'string' && typeof (item as ChecklistItem).done === 'boolean');
}

function formatElapsed(seconds: number) {
  const hours = Math.floor(seconds / 3600).toString().padStart(2, '0');
  const minutes = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
  const rest = (seconds % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}:${rest}`;
}

const AUDIT_LABELS: Record<string, string> = {
  BRIEFING_SAVED: 'Mensagem aos jogadores atualizada',
  COMBAT_ENCOUNTER_CREATED: 'Combate preparado',
  COMBAT_STARTED: 'Combate iniciado',
  COMBAT_TURN_ADVANCED: 'Turno avançado',
  COMBAT_ENDED: 'Combate encerrado',
  FILE_ATTACHMENT_UPLOADED: 'Anexo adicionado',
  FILE_COMMENT_CREATED: 'Comentário adicionado',
  FILE_GRANT_GRANTED: 'Arquivo liberado para um jogador',
  FILE_GRANT_DISABLED: 'Liberação de arquivo desativada',
  FILE_GRANT_REVOKED: 'Acesso a um arquivo retirado',
  FILE_PERMANENTLY_DELETED: 'Arquivo excluído para sempre',
  FILE_PUBLISHED: 'Arquivo publicado',
  FILE_UNPUBLISHED: 'Arquivo ocultado',
  FILES_PUBLISHED: 'Vários arquivos publicados',
  FILES_UNPUBLISHED: 'Vários arquivos ocultados',
  INVITE_ACCEPTED: 'Convite aceito',
  INVITE_CREATED: 'Convite enviado',
  INVITE_REVOKED: 'Convite cancelado',
  LOGIN: 'Entrada na conta',
  MEMBER_AUDIENCE_UPDATED: 'Grupo de segredos alterado',
  MEMBER_LEFT: 'Jogador saiu da campanha',
  MEMBER_REMOVED: 'Jogador removido',
  PLAYER_CHARACTER_CREATED: 'Personagem criado por jogador',
  PLAYER_CHARACTER_UPDATED: 'Ficha alterada por jogador',
  PLAYER_MODE_ENABLED: 'Área do jogador ativada',
  PLAYER_MODE_DISABLED: 'Área do jogador pausada',
  PLAYER_VIEW_PREVIEWED: 'Acesso de jogador conferido'
};

function describeAudit(event: AuditEventItem) {
  return AUDIT_LABELS[event.action] ?? 'Alteração na campanha';
}

export function SessionCommandCenter({ campaignId, initialPlanId }: SessionCommandCenterProps) {
  const [sessions, setSessions] = useState<CampaignFile[]>([]);
  const [plans, setPlans] = useState<SessionPlanning[]>([]);
  const [choice, setChoice] = useState<SessionChoice | null>(null);
  const [publishedCount, setPublishedCount] = useState(0);
  const [publishedTotal, setPublishedTotal] = useState(0);
  const [activity, setActivity] = useState<AuditEventItem[]>([]);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  // Marcações rápidas partem sempre do estado mais recente e são gravadas em ordem.
  const latest = useRef<{ plans: SessionPlanning[]; sessions: CampaignFile[] }>({ plans: [], sessions: [] });
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sessionPlans, sessionFiles, playerMode, audit] = await Promise.all([sessionPlansApi.list(campaignId), filesApi.list(campaignId, { scope: 'active', type: 'SESSION', sort: 'updatedAt', direction: 'desc' }), playerModeApi.get(campaignId), auditApi.list(campaignId, 24)]);
      latest.current = { plans: sessionPlans, sessions: sessionFiles };
      setPlans(sessionPlans);
      setSessions(sessionFiles);
      setChoice((current) => {
        const stillThere = current && (current.kind === 'plan' ? sessionPlans : sessionFiles).some((item) => item.id === current.id);
        return stillThere ? current : pickInitialSession(sessionPlans, sessionFiles, initialPlanId);
      });
      setPublishedCount(playerMode.files.filter((file) => file.isVisible).length);
      setPublishedTotal(playerMode.files.length);
      setActivity(audit);
    } catch (error) {
      toast({ tone: 'error', title: 'Sala de sessão indisponível', message: error instanceof Error ? error.message : 'Tente recarregar.' });
    } finally {
      setLoading(false);
    }
  }, [campaignId, initialPlanId, toast]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const selectedPlan = useMemo(() => choice?.kind === 'plan' ? plans.find((plan) => plan.id === choice.id) ?? null : null, [choice, plans]);
  const selectedFile = useMemo(() => choice?.kind === 'file' ? sessions.find((file) => file.id === choice.id) ?? null : null, [choice, sessions]);
  const selectedName = selectedPlan?.name ?? selectedFile?.name ?? null;
  const lists = selectedPlan
    ? PLAN_LISTS.map(({ key, title }) => ({ key, title, items: selectedPlan[key], onToggle: (index: number) => togglePlanItem(selectedPlan.id, key, index) }))
    : selectedFile
      ? [{ key: 'checklist', title: 'Checklist', items: checklistOf(selectedFile), onToggle: (index: number) => toggleFileItem(selectedFile.id, index) }]
      : [];
  const allItems = lists.flatMap((list) => list.items);

  function enqueueSave(save: () => Promise<unknown>) {
    saveQueue.current = saveQueue.current.then(save).then(() => undefined).catch(async (error: unknown) => {
      toast({ tone: 'error', title: 'Marcação não salva', message: error instanceof Error ? error.message : 'Tente novamente.' });
      await load();
    });
  }

  function togglePlanItem(planId: string, key: PlanListKey, index: number) {
    const plan = latest.current.plans.find((item) => item.id === planId);
    if (!plan) return;
    const items = toggleItem(plan[key], index);
    latest.current.plans = latest.current.plans.map((item) => item.id === planId ? { ...item, [key]: items } : item);
    setPlans(latest.current.plans);
    enqueueSave(() => sessionPlansApi.update(planId, { [key]: items }));
  }

  function toggleFileItem(fileId: string, index: number) {
    const file = latest.current.sessions.find((item) => item.id === fileId);
    if (!file) return;
    const data = { ...(file.data ?? {}), checklist: toggleItem(checklistOf(file), index) };
    latest.current.sessions = latest.current.sessions.map((item) => item.id === fileId ? { ...item, data } : item);
    setSessions(latest.current.sessions);
    enqueueSave(() => filesApi.update(fileId, { data }));
  }

  function resetTimer() {
    setRunning(false);
    setElapsed(0);
  }

  if (loading) return <main className={styles.loading}><div className={styles.loadingBar} /><div className={styles.loadingGrid}><div /><div /></div></main>;

  return <main className={styles.page}>
    <PageHeader title={selectedName ?? 'Sala de sessão'} description="O que você preparou, o combate e o tempo da mesa em um só lugar." actions={<>
      <Link href={`/campaigns/${campaignId}/modo-jogador`} className={styles.linkButton}><ShieldCheck size={14} /> Publicados: {publishedCount} de {publishedTotal}</Link>
      <Button variant="secondary" size="sm" icon={<RefreshCw size={14} />} onClick={() => void load()}>Atualizar</Button>
    </>} />

    <section className={styles.sessionPicker} aria-label="Escolher sessão">
      {plans.length + sessions.length > 0 && <label>
        <span>Sessão</span>
        <select value={choice ? `${choice.kind}:${choice.id}` : ''} onChange={(event) => {
          const [kind, id] = event.target.value.split(':');
          if (id) setChoice({ kind: kind === 'plan' ? 'plan' : 'file', id });
        }}>
          {plans.length > 0 && <optgroup label="Planejamentos">{plans.map((plan) => <option key={plan.id} value={`plan:${plan.id}`}>{plan.name}{plan.status === 'COMPLETED' ? ' (concluída)' : ''}</option>)}</optgroup>}
          {sessions.length > 0 && <optgroup label="Arquivos de sessão">{sessions.map((file) => <option key={file.id} value={`file:${file.id}`}>{file.name}</option>)}</optgroup>}
        </select>
      </label>}
      {selectedPlan && <Link href={`/campaigns/${campaignId}/sessoes?plano=${selectedPlan.id}`} className={styles.openLink}><NotebookPen size={13} /> Editar preparação</Link>}
      {selectedFile && <Link href={`/campaigns/${campaignId}/arquivos/${selectedFile.id}`} className={styles.openLink}><ExternalLink size={13} /> Abrir arquivo</Link>}
      <Link href={libraryHref(campaignId, 'SESSION') as never} className={styles.openLink}><FileText size={13} /> Arquivos de sessão</Link>
    </section>

    <div className={styles.grid}>
      <div className={styles.column}>
        <Panel title="Preparação" action={allItems.length > 0 ? <Badge tone={countDone(allItems) === allItems.length ? 'success' : 'warning'}>{countDone(allItems)}/{allItems.length} feitos</Badge> : undefined}>
          {!selectedName
            ? <EmptyState icon={<FileText size={18} />} title="Nenhuma sessão ainda" description="Prepare a primeira sessão na aba Preparar. Ela aparece aqui na hora de jogar." />
            : allItems.length === 0
              ? <EmptyState icon={<ListChecks size={18} />} title="Nada preparado ainda" description={selectedPlan ? 'Adicione objetivos, roteiro ou checklist na aba Preparar.' : 'Abra o arquivo de sessão e adicione itens ao checklist.'} />
              : <div className={styles.planLists}>{lists.filter((list) => list.items.length > 0).map((list) => <section key={list.key}>
                  <h3>{list.title}</h3>
                  <div className={styles.checklist}>{list.items.map((item, index) => <button type="button" role="checkbox" aria-checked={item.done} className={`${styles.checkItem} ${item.done ? styles.checkItemDone : ''}`} key={item.id ?? index} onClick={() => list.onToggle(index)}><span>{item.done ? <Check size={14} /> : <Circle size={14} />}</span><span>{item.label}</span></button>)}</div>
                </section>)}</div>}
          {selectedPlan?.summary && <p className={styles.planSummary}>{selectedPlan.summary}</p>}
          {selectedPlan && selectedPlan.files.length > 0 && <div className={styles.quickLinks} aria-label="Fichas desta sessão">{selectedPlan.files.filter((file) => !file.isTrashed).map((file) => <Link key={file.id} href={`/campaigns/${campaignId}/arquivos/${file.id}`}><FileText size={13} /> {file.name}</Link>)}</div>}
        </Panel>
        <CombatEncounterPanel campaignId={campaignId} sessionId={selectedPlan?.id} />
      </div>
      <div className={styles.column}>
        <Panel title="Tempo de mesa" action={<Badge tone={running ? 'success' : 'neutral'}>{running ? 'Ao vivo' : 'Pausado'}</Badge>}><div className={styles.timerCard}><Clock3 size={18} /><strong>{formatElapsed(elapsed)}</strong><div className={styles.timerActions}><Button variant="primary" size="sm" icon={running ? <Pause size={14} /> : <Play size={14} />} onClick={() => setRunning((value) => !value)}>{running ? 'Pausar' : 'Iniciar'}</Button><Button variant="ghost" size="sm" onClick={resetTimer}>Zerar</Button></div></div><div className={styles.quickLinks}><Link href={`/campaigns/${campaignId}/investigacao`}><ListChecks size={14} /> Quadro de investigação</Link><Link href={`/campaigns/${campaignId}/mapa`}><ExternalLink size={14} /> Mapas</Link></div></Panel>
        <Panel title="Atividade recente" action={activity.length > 5 && <Button variant="ghost" size="sm" onClick={() => setShowAllActivity((value) => !value)}>{showAllActivity ? 'Ver menos' : 'Ver mais'}</Button>}>{activity.length === 0 ? <p className={styles.muted}>Nada registrado ainda.</p> : <div className={styles.activity}>{activity.slice(0, showAllActivity ? undefined : 5).map((event) => <div className={styles.activityRow} key={event.id}><span className={styles.activityDot} /><div><strong>{describeAudit(event)}</strong><small>{event.actor?.name ?? 'Sistema'} · {new Date(event.createdAt).toLocaleString('pt-BR')}</small></div></div>)}</div>}</Panel>
      </div>
    </div>
  </main>;
}
