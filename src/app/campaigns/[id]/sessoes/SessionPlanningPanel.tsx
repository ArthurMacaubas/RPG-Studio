'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';
import { Check, ExternalLink, Play, Plus, Save, Trash2 } from 'lucide-react';
import { filesApi, hypothesesApi, sessionPlansApi, boardViewsApi } from '@/lib/api';
import type { CampaignFile, InvestigationBoardViewItem, InvestigationHypothesis, SessionPlanItem, SessionPlanning } from '@/types';
import { PageSkeleton } from '@/components/PageSkeleton';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import styles from './sessionPlanning.module.css';
import SessionContextPanel from './SessionContextPanel';
import { findPreviousSession, orderSessionPlans } from './sessionContextSelectors';

const DISCARD = { title: 'Sair sem salvar?', message: 'As mudanças neste planejamento ainda não foram salvas.', confirmLabel: 'Sair sem salvar', cancelLabel: 'Continuar editando' };

type ItemKey = 'checklist' | 'objectives' | 'agenda';
type Draft = Omit<SessionPlanning, 'id' | 'campaignId' | 'files' | 'hypotheses' | 'views' | 'completedAt'> & { id: string; completedAt: string | null };

function makeItem(label = ''): SessionPlanItem {
  return { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, label, done: false };
}

/** Linhas deixadas em branco não vão para o planejamento. */
function filledItems(items: SessionPlanItem[]) {
  return items.filter((item) => item.label.trim());
}

function toDraft(plan: SessionPlanning): Draft {
  return {
    id: plan.id,
    name: plan.name,
    date: plan.date,
    summary: plan.summary,
    checklist: plan.checklist.map((item) => ({ ...item })),
    objectives: plan.objectives.map((item) => ({ ...item })),
    agenda: plan.agenda.map((item) => ({ ...item })),
    postSummary: plan.postSummary,
    status: plan.status,
    completedAt: plan.completedAt,
    order: plan.order
  };
}

function localDateValue(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isoDateValue(value: string) {
  return value ? new Date(value).toISOString() : null;
}

export default function SessionPlanningPanel({ campaignId, initialPlanId = '' }: { campaignId: string; initialPlanId?: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [plans, setPlans] = useState<SessionPlanning[]>([]);
  const [selectedId, setSelectedId] = useState(initialPlanId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [files, setFiles] = useState<CampaignFile[]>([]);
  const [hypotheses, setHypotheses] = useState<InvestigationHypothesis[]>([]);
  const [views, setViews] = useState<InvestigationBoardViewItem[]>([]);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [linksChanged, setLinksChanged] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const selectedPlan = useMemo(() => plans.find((plan) => plan.id === selectedId) ?? null, [plans, selectedId]);
  const previousPlan = useMemo(() => findPreviousSession(plans, selectedId), [plans, selectedId]);

  const unsaved = Boolean(draft && selectedPlan) && (linksChanged || JSON.stringify(draft) !== JSON.stringify(toDraft(selectedPlan!)));

  // Links de navegação interna não disparam beforeunload, então a confirmação também cobre cliques.
  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!link || link.getAttribute('target') === '_blank' || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = new URL((link as HTMLAnchorElement).href);
      if (target.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      void confirm(DISCARD).then((accepted) => { if (accepted) router.push(`${target.pathname}${target.search}${target.hash}` as never); });
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [unsaved, confirm, router]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [nextPlans, nextFiles, nextHypotheses, nextViews] = await Promise.all([
        sessionPlansApi.list(campaignId),
        filesApi.list(campaignId, { scope: 'active', sort: 'name', direction: 'asc' }),
        hypothesesApi.list(campaignId),
        boardViewsApi.list(campaignId)
      ]);
      const orderedPlans = orderSessionPlans(nextPlans);
      setPlans(orderedPlans);
      setFiles(nextFiles);
      setHypotheses(nextHypotheses);
      setViews(nextViews.views);
      const nextId = selectedId && orderedPlans.some((plan) => plan.id === selectedId) ? selectedId : orderedPlans[0]?.id ?? '';
      setSelectedId(nextId);
      setDraft(orderedPlans.find((plan) => plan.id === nextId) ? toDraft(orderedPlans.find((plan) => plan.id === nextId)!) : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os planejamentos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function selectPlan(id: string) {
    if (id === selectedId || (unsaved && !(await confirm(DISCARD)))) return;
    setLinksChanged(false);
    setSelectedId(id);
    const plan = plans.find((item) => item.id === id);
    setDraft(plan ? toDraft(plan) : null);
    setMessage('');
    setError('');
  }

  function scrollToPlanning() {
    const target = document.getElementById('session-planning-editor');
    if (!target) return;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    target.scrollIntoView({ behavior, block: 'start' });
  }

  async function createPlan(event: React.FormEvent) {
    event.preventDefault();
    if (!newName.trim() || (unsaved && !(await confirm(DISCARD)))) return;
    setBusy(true);
    setError('');
    try {
      const plan = await sessionPlansApi.create(campaignId, { name: newName.trim(), checklist: [], objectives: [], agenda: [], fileIds: [], hypothesisIds: [], viewIds: [] });
      setPlans((current) => orderSessionPlans([...current, plan]));
      setSelectedId(plan.id);
      setDraft(toDraft(plan));
      setNewName('');
      setLinksChanged(false);
      setMessage('Planejamento criado.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível criar o planejamento.');
    } finally {
      setBusy(false);
    }
  }

  async function savePlan(status?: 'PLANNED' | 'COMPLETED') {
    if (!draft) return false;
    setBusy(true);
    setError('');
    try {
      const updated = await sessionPlansApi.update(draft.id, {
        name: draft.name,
        date: draft.date,
        summary: draft.summary,
        checklist: filledItems(draft.checklist),
        objectives: filledItems(draft.objectives),
        agenda: filledItems(draft.agenda),
        postSummary: draft.postSummary,
        status: status ?? draft.status,
        order: draft.order,
        fileIds: draftFiles,
        hypothesisIds: draftHypotheses,
        viewIds: draftViews
      });
      setPlans((current) => orderSessionPlans(current.map((plan) => plan.id === updated.id ? updated : plan)));
      setDraft(toDraft(updated));
      setLinksChanged(false);
      setMessage(status === 'COMPLETED' ? 'Sessão concluída; só você vê este planejamento.' : 'Planejamento salvo.');
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o planejamento.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function playPlan() {
    if (draft && await savePlan()) router.push(`/campaigns/${campaignId}/sala?plano=${draft.id}` as never);
  }

  async function removePlan() {
    if (!draft || !(await confirm({ title: 'Remover planejamento?', message: 'Os arquivos de sessão da Biblioteca não mudam. Não dá para desfazer.', confirmLabel: 'Remover planejamento' }))) return;
    setBusy(true);
    setError('');
    try {
      await sessionPlansApi.remove(draft.id);
      const remaining = plans.filter((plan) => plan.id !== draft.id);
      setPlans(remaining);
      setSelectedId(remaining[0]?.id ?? '');
      setDraft(remaining[0] ? toDraft(remaining[0]) : null);
      setLinksChanged(false);
      setMessage('Planejamento removido.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover o planejamento.');
    } finally {
      setBusy(false);
    }
  }

  function updateItems(key: ItemKey, updater: (items: SessionPlanItem[]) => SessionPlanItem[]) {
    setDraft((current) => current ? { ...current, [key]: updater(current[key]) } : current);
  }

  function addItem(key: ItemKey) {
    updateItems(key, (items) => [...items, makeItem()]);
  }

  function updateItem(key: ItemKey, id: string, patch: Partial<SessionPlanItem>) {
    updateItems(key, (items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function removeItem(key: ItemKey, id: string) {
    updateItems(key, (items) => items.filter((item) => item.id !== id));
  }

  const draftFiles = draft ? plans.find((plan) => plan.id === draft.id)?.files.map((file) => file.id) ?? [] : [];
  const draftHypotheses = draft ? plans.find((plan) => plan.id === draft.id)?.hypotheses.map((hypothesis) => hypothesis.id) ?? [] : [];
  const draftViews = draft ? plans.find((plan) => plan.id === draft.id)?.views.map((view) => view.id) ?? [] : [];

  function setLinked(kind: 'files' | 'hypotheses' | 'views', values: string[]) {
    if (!draft) return;
    setLinksChanged(true);
    const nextPlan = kind === 'files' ? { ...selectedPlan!, files: [...selectedPlan!.files.filter((file) => values.includes(file.id) && !files.some((item) => item.id === file.id)), ...files.filter((file) => values.includes(file.id)).map((file) => ({ id: file.id, name: file.name, type: file.type, isArchived: file.isArchived, isTrashed: file.isTrashed }))] } : kind === 'hypotheses' ? { ...selectedPlan!, hypotheses: hypotheses.filter((item) => values.includes(item.id)).map((item) => ({ id: item.id, title: item.title, status: item.status })) } : { ...selectedPlan!, views: views.filter((view) => values.includes(view.id)).map((item) => ({ id: item.id, name: item.name, kind: item.kind })) };
    setPlans((current) => current.map((item) => item.id === draft.id ? nextPlan : item));
  }

  if (loading) return <PageSkeleton />;

  return (
    <section className={styles.panel} aria-label="Preparar sessões">
      <PageHeader title="Preparar sessões" description="Monte objetivos, roteiro e checklist. Só você vê; na hora do jogo, eles aparecem na aba Jogar." actions={<Link className={styles.archiveLink} href={libraryHref(campaignId, 'SESSION') as never}>Arquivos de sessão</Link>} />
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}
      <div className={styles.layout} id="session-planning-editor">
        <aside className={styles.list} aria-label="Planejamentos existentes">
          <form className={styles.createForm} onSubmit={createPlan}><label htmlFor="new-session-plan">Novo planejamento</label><div className={styles.inline}><input id="new-session-plan" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={160} placeholder="Ex.: Sessão 01 — investigação" /><button type="submit" disabled={busy || !newName.trim()} aria-label="Criar planejamento"><Plus size={15} /></button></div></form>
          {plans.length === 0 ? <p className={styles.muted}>Nenhum planejamento ainda.</p> : <div className={styles.planList}>{plans.map((plan) => <button type="button" key={plan.id} className={`${styles.planButton} ${selectedId === plan.id ? styles.planButtonActive : ''}`} onClick={() => void selectPlan(plan.id)}><strong>{plan.name}</strong><small>{plan.status === 'COMPLETED' ? 'Concluída' : 'Rascunho'} · {plan.objectives.length} {plan.objectives.length === 1 ? 'objetivo' : 'objetivos'}</small></button>)}</div>}
        </aside>
        {draft && selectedPlan ? <div className={styles.editor}>
          <div className={styles.editorTop}><div><span className={styles.eyebrow}>{unsaved ? 'Alterações não salvas' : 'Tudo salvo'}</span><h2>{draft.name || 'Sem título'}</h2></div><div className={styles.actions}><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => void removePlan()} disabled={busy}>Remover</Button>{draft.status !== 'COMPLETED' && <Button size="sm" variant="ghost" icon={<Check size={14} />} onClick={() => void savePlan('COMPLETED')} disabled={busy || !draft.name.trim()}>Concluir</Button>}<Button size="sm" variant="secondary" icon={<Save size={14} />} onClick={() => void savePlan()} disabled={busy || !draft.name.trim()}>Salvar</Button><Button size="sm" icon={<Play size={14} />} onClick={() => void playPlan()} disabled={busy || !draft.name.trim()}>Levar para a mesa</Button></div></div>
          <div className={styles.fields}><label>Título<input value={draft.name} onChange={(event) => setDraft((current) => current ? { ...current, name: event.target.value } : current)} maxLength={160} /></label><label>Data<input type="datetime-local" value={localDateValue(draft.date)} onChange={(event) => setDraft((current) => current ? { ...current, date: isoDateValue(event.target.value) } : current)} /></label><label className={styles.wide}>Resumo da sessão<textarea value={draft.summary ?? ''} onChange={(event) => setDraft((current) => current ? { ...current, summary: event.target.value } : current)} maxLength={4000} rows={3} /></label></div>
          <div className={styles.itemGrid}><ItemEditor title="Objetivos" items={draft.objectives} onAdd={() => addItem('objectives')} onChange={(id, patch) => updateItem('objectives', id, patch)} onRemove={(id) => removeItem('objectives', id)} /><ItemEditor title="Roteiro" items={draft.agenda} onAdd={() => addItem('agenda')} onChange={(id, patch) => updateItem('agenda', id, patch)} onRemove={(id) => removeItem('agenda', id)} /><ItemEditor title="Checklist" items={draft.checklist} onAdd={() => addItem('checklist')} onChange={(id, patch) => updateItem('checklist', id, patch)} onRemove={(id) => removeItem('checklist', id)} /></div>
          <label className={styles.postSummary}>Resumo pós-sessão<textarea value={draft.postSummary ?? ''} onChange={(event) => setDraft((current) => current ? { ...current, postSummary: event.target.value } : current)} maxLength={20000} rows={5} placeholder="Notas privadas após a mesa…" /></label>
          <div className={styles.linksGrid}><LinkSelect label="Fichas vinculadas" values={draftFiles} options={files.map((file) => ({ id: file.id, label: file.name }))} onChange={(values) => setLinked('files', values)} /><LinkSelect label="Hipóteses vinculadas" values={draftHypotheses} options={hypotheses.map((item) => ({ id: item.id, label: item.title }))} onChange={(values) => setLinked('hypotheses', values)} /><LinkSelect label="Vistas vinculadas" values={draftViews} options={views.map((view) => ({ id: view.id, label: `${view.name} · ${view.kind}` }))} onChange={(values) => setLinked('views', values)} /></div>
          <div className={styles.linkedSummary}><strong>Atalhos</strong><div className={styles.linkedRows}>{selectedPlan.files.map((file) => <a key={file.id} href={`/campaigns/${campaignId}/arquivos/${file.id}`}><ExternalLink size={13} /> {file.name}{file.isTrashed ? ' (na lixeira)' : ''}</a>)}{selectedPlan.hypotheses.map((hypothesis) => <button type="button" key={hypothesis.id} onClick={() => router.push(`/campaigns/${campaignId}/investigacao?hypothesisId=${encodeURIComponent(hypothesis.id)}`)}><ExternalLink size={13} /> Destacar hipótese: {hypothesis.title}</button>)}{selectedPlan.views.map((view) => <button type="button" key={view.id} onClick={() => router.push(`/campaigns/${campaignId}/investigacao?viewId=${encodeURIComponent(view.id)}`)}><ExternalLink size={13} /> Restaurar vista: {view.name}</button>)}</div></div>
        </div> : <div className={styles.empty}><h2>Prepare a primeira sessão</h2><p>Dê um nome a ela na caixa ao lado para começar.</p></div>}
      </div>
      <SessionContextPanel
        campaignId={campaignId}
        selectedPlan={selectedPlan}
        previousPlan={previousPlan}
        onSelectPlan={(id) => void selectPlan(id)}
        onResumePlanning={scrollToPlanning}
      />
    </section>
  );
}

function ItemEditor({ title, items, onAdd, onChange, onRemove }: { title: string; items: SessionPlanItem[]; onAdd: () => void; onChange: (id: string, patch: Partial<SessionPlanItem>) => void; onRemove: (id: string) => void }) {
  return <section className={styles.itemSection}><div className={styles.itemHeading}><h3>{title}</h3><button type="button" onClick={onAdd}><Plus size={13} /> Item</button></div>{items.length === 0 && <p className={styles.muted}>Nenhum item.</p>}{items.map((item) => <div className={styles.itemRow} key={item.id}><input type="checkbox" checked={item.done} onChange={(event) => onChange(item.id, { done: event.target.checked })} aria-label={`Concluir ${title.toLowerCase()}`} /><input value={item.label} onChange={(event) => onChange(item.id, { label: event.target.value })} maxLength={240} aria-label={`${title}: descrição`} /><button type="button" onClick={() => onRemove(item.id)} aria-label={`Remover item de ${title}`}><Trash2 size={13} /></button></div>)}</section>;
}

function LinkSelect({ label, values, options, onChange }: { label: string; values: string[]; options: Array<{ id: string; label: string }>; onChange: (values: string[]) => void }) {
  const toggle = (id: string, checked: boolean) => onChange(checked ? [...values, id] : values.filter((value) => value !== id));
  return <fieldset className={styles.linkSelect}><legend>{label}</legend>{options.length === 0 ? <p className={styles.muted}>Nada para vincular ainda.</p> : <div className={styles.linkOptions}>{options.map((option) => <label key={option.id}><input type="checkbox" checked={values.includes(option.id)} onChange={(event) => toggle(option.id, event.target.checked)} /><span>{option.label}</span></label>)}</div>}</fieldset>;
}
