'use client';

import { leftovers } from '@/lib/sessionRoom';
import { plural } from '@/lib/plural';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { filesApi, hypothesesApi, sessionPlansApi, boardViewsApi } from '@/lib/api';
import type { CampaignFile, InvestigationBoardViewItem, InvestigationHypothesis, SessionPlanItem, SessionPlanning } from '@/types';
import { PageSkeleton } from '@/components/PageSkeleton';
import { ShortDate } from '@/components/ShortDate';
import { StatusItems } from '@/components/StatusBar';
import { TypeLabel } from '@/components/TypeLabel';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatMinutes } from '@/lib/minutes';
import styles from './sessionPlanning.module.css';
import SessionContextPanel from './SessionContextPanel';
import { findPreviousSession, orderSessionPlans } from './sessionContextSelectors';

const DISCARD = { title: 'Sair sem salvar?', message: 'As mudanças nesta sessão ainda não foram salvas.', confirmLabel: 'Sair sem salvar', cancelLabel: 'Continuar editando' };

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

export default function SessionPlanningPanel({ campaignId, initialPlanId = '', startNew = false }: { campaignId: string; initialPlanId?: string; startNew?: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [plans, setPlans] = useState<SessionPlanning[]>([]);
  const [selectedId, setSelectedId] = useState(initialPlanId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [files, setFiles] = useState<CampaignFile[]>([]);
  const [hypotheses, setHypotheses] = useState<InvestigationHypothesis[]>([]);
  const [views, setViews] = useState<InvestigationBoardViewItem[]>([]);
  const [newName, setNewName] = useState('');
  const [carry, setCarry] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [linksChanged, setLinksChanged] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const newNameRef = useRef<HTMLInputElement>(null);

  // O Painel chega aqui com ?nova=1: o cursor já fica no nome da sessão.
  useEffect(() => { if (startNew && !loading) newNameRef.current?.focus(); }, [startNew, loading]);

  const selectedPlan = useMemo(() => plans.find((plan) => plan.id === selectedId) ?? null, [plans, selectedId]);
  const pending = useMemo(() => leftovers(plans), [plans]);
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
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as sessões.');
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
      const plan = await sessionPlansApi.create(campaignId, { name: newName.trim(), checklist: [], objectives: (carry && pending?.objectives) || [], agenda: (carry && pending?.agenda) || [], fileIds: [], hypothesisIds: [], viewIds: [] });
      setPlans((current) => orderSessionPlans([...current, plan]));
      setSelectedId(plan.id);
      setDraft(toDraft(plan));
      setNewName('');
      setLinksChanged(false);
      setMessage('Sessão criada.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível criar a sessão.');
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
      setMessage(status === 'COMPLETED' ? 'Sessão concluída.' : 'Sessão salva.');
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a sessão.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function playPlan() {
    if (draft && await savePlan()) router.push(`/campaigns/${campaignId}/sala?plano=${draft.id}` as never);
  }

  async function removePlan() {
    if (!draft || !(await confirm({ title: 'Apagar esta sessão?', message: 'Pauta, objetivos e anotações somem. Os arquivos da Biblioteca não mudam. Não dá para desfazer.', confirmLabel: 'Apagar sessão' }))) return;
    setBusy(true);
    setError('');
    try {
      await sessionPlansApi.remove(draft.id);
      const remaining = plans.filter((plan) => plan.id !== draft.id);
      setPlans(remaining);
      setSelectedId(remaining[0]?.id ?? '');
      setDraft(remaining[0] ? toDraft(remaining[0]) : null);
      setLinksChanged(false);
      setMessage('Sessão apagada.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível apagar a sessão.');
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

  function moveItem(key: ItemKey, index: number, step: 1 | -1) {
    updateItems(key, (items) => {
      const next = [...items];
      const [item] = next.splice(index, 1);
      next.splice(index + step, 0, item!);
      return next;
    });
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

  const planned = draft?.agenda.reduce((sum, scene) => sum + (scene.minutes ?? 0), 0) ?? 0;
  const edit = (patch: Partial<Draft>) => setDraft((current) => current ? { ...current, ...patch } : current);
  const items = (key: ItemKey) => ({
    items: draft?.[key] ?? [],
    onAdd: () => addItem(key),
    onChange: (id: string, patch: Partial<SessionPlanItem>) => updateItem(key, id, patch),
    onMove: (index: number, step: 1 | -1) => moveItem(key, index, step),
    onRemove: (id: string) => removeItem(key, id)
  });

  return (
    <div>
      <PageHeader title="Sessões" actions={<>
        <ButtonLink className={styles.wide} href={libraryHref(campaignId, 'SESSION')}>Arquivos de sessão</ButtonLink>
        {draft && <Button variant="secondary" onClick={() => void savePlan()} disabled={busy || !unsaved || !draft.name.trim()}>Salvar</Button>}
        {draft && <Button onClick={() => void playPlan()} disabled={busy || !draft.name.trim()}>Abrir mesa</Button>}
      </>} />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.layout} id="session-planning-editor">
        <aside className={styles.box} aria-label="Sessões">
          <form className={styles.create} onSubmit={createPlan}>
            <input ref={newNameRef} value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={160} placeholder="Nome da nova sessão" aria-label="Nome da nova sessão" />
            <Button type="submit" variant="secondary" disabled={busy || !newName.trim()}>Criar</Button>
          </form>
          {pending && newName.trim() && <label className={styles.carry}><input type="checkbox" checked={carry} onChange={(event) => setCarry(event.target.checked)} />Trazer {plural(pending.count, 'pendência', 'pendências')} de {pending.from}</label>}
          {plans.length === 0 && <p className={styles.muted}>Nenhuma sessão ainda.</p>}
          {plans.map((plan) => <button type="button" key={plan.id} className={`${styles.plan} ${selectedId === plan.id ? styles.planOn : ''}`} aria-current={selectedId === plan.id ? 'true' : undefined} onClick={() => void selectPlan(plan.id)}><b>{plan.name}</b><span>{plan.status === 'COMPLETED' ? 'Concluída' : plan.date ? <ShortDate iso={plan.date} /> : 'Sem data'}</span></button>)}
        </aside>

        {draft && selectedPlan ? <>
          <div className={styles.column}>
            <section className={styles.box} aria-label="Dados da sessão">
              <div className={styles.fields}>
                <label>Nome<input value={draft.name} onChange={(event) => edit({ name: event.target.value })} maxLength={160} /></label>
                <label>Data<input type="datetime-local" value={localDateValue(draft.date)} onChange={(event) => edit({ date: isoDateValue(event.target.value) })} /></label>
                <label className={styles.full}>Resumo<textarea value={draft.summary ?? ''} onChange={(event) => edit({ summary: event.target.value })} maxLength={4000} rows={2} /></label>
              </div>
            </section>
            <ItemEditor title="Pauta" note={planned ? `${draft.agenda.length} ${draft.agenda.length === 1 ? 'cena' : 'cenas'}, ${formatMinutes(planned)}` : undefined} addLabel="Cena" timed {...items('agenda')} />
            <div className={styles.pair}>
              <ItemEditor title="Objetivos" addLabel="Objetivo" {...items('objectives')} />
              <ItemEditor title="Preparo" addLabel="Item" {...items('checklist')} />
            </div>
            <section className={styles.box}>
              <h2 id="post-title">Anotações da mesa</h2>
              <textarea className={styles.notes} aria-labelledby="post-title" value={draft.postSummary ?? ''} onChange={(event) => edit({ postSummary: event.target.value })} maxLength={20000} rows={5} placeholder="O que aconteceu na sessão. Só você vê." />
            </section>
          </div>
          <div className={styles.column}>
            <LinkSelect label="Arquivos ligados" values={draftFiles} options={files.map((file) => ({ id: file.id, label: file.name, content: <TypeLabel type={file.type}>{file.name}</TypeLabel>, href: `/campaigns/${campaignId}/arquivos/${file.id}` }))} onChange={(values) => setLinked('files', values)} />
            <LinkSelect label="Hipóteses" values={draftHypotheses} options={hypotheses.map((item) => ({ id: item.id, label: item.title, href: `/campaigns/${campaignId}/investigacao?hypothesisId=${encodeURIComponent(item.id)}` }))} onChange={(values) => setLinked('hypotheses', values)} />
            <LinkSelect label="Vistas do quadro" values={draftViews} options={views.map((view) => ({ id: view.id, label: view.name, href: `/campaigns/${campaignId}/investigacao?viewId=${encodeURIComponent(view.id)}` }))} onChange={(values) => setLinked('views', values)} />
            <div className={styles.end}>
              {draft.status === 'COMPLETED'
                ? <Button variant="secondary" onClick={() => void savePlan('PLANNED')} disabled={busy}>Reabrir sessão</Button>
                : <Button variant="secondary" onClick={() => void savePlan('COMPLETED')} disabled={busy || !draft.name.trim()}>Marcar como concluída</Button>}
              <Button variant="ghost" onClick={() => void removePlan()} disabled={busy}>Apagar</Button>
            </div>
          </div>
        </> : <p className={styles.blank}>Dê um nome à próxima sessão para montar a pauta, os objetivos e o preparo.</p>}
      </div>
      <SessionContextPanel
        campaignId={campaignId}
        selectedPlan={selectedPlan}
        previousPlan={previousPlan}
        onSelectPlan={(id) => void selectPlan(id)}
        onResumePlanning={scrollToPlanning}
      />
      <StatusItems><span role="status">{unsaved ? 'Mudanças não salvas' : message || 'Tudo salvo'}</span></StatusItems>
    </div>
  );
}

type ItemEditorProps = { title: string; note?: string; addLabel: string; timed?: boolean; items: SessionPlanItem[]; onAdd: () => void; onChange: (id: string, patch: Partial<SessionPlanItem>) => void; onMove: (index: number, step: 1 | -1) => void; onRemove: (id: string) => void };

function ItemEditor({ title, note, addLabel, timed = false, items, onAdd, onChange, onMove, onRemove }: ItemEditorProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const grew = useRef(false);
  useEffect(() => {
    if (!grew.current) return;
    grew.current = false;
    listRef.current?.querySelector<HTMLInputElement>('div:last-of-type > input[maxlength]')?.focus();
  }, [items.length]);
  const add = () => { grew.current = true; onAdd(); };
  return (
    <section className={styles.box} aria-label={title}>
      <h2>{title} <span>{note}</span></h2>
      <div ref={listRef}>
        {items.map((item, index) => (
          <div className={styles.item} key={item.id}>
            <input type="checkbox" checked={item.done} onChange={(event) => onChange(item.id, { done: event.target.checked })} aria-label={`Concluir ${item.label || 'item'}`} />
            <input value={item.label} onChange={(event) => onChange(item.id, { label: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} maxLength={240} placeholder={addLabel} aria-label={`${title}, linha ${index + 1}`} />
            {timed && <label className={styles.minutes}><input type="number" min={0} max={600} value={item.minutes ?? ''} placeholder="0" onChange={(event) => onChange(item.id, { minutes: Math.min(600, Math.max(0, Math.trunc(Number(event.target.value)))) || undefined })} aria-label={`Minutos previstos para ${item.label || 'a cena'}`} /> min</label>}
            <button type="button" disabled={index === 0} onClick={() => onMove(index, -1)} aria-label={`Subir ${item.label || 'item'}`}><ChevronUp size={16} /></button>
            <button type="button" disabled={index === items.length - 1} onClick={() => onMove(index, 1)} aria-label={`Descer ${item.label || 'item'}`}><ChevronDown size={16} /></button>
            <button type="button" onClick={() => onRemove(item.id)} aria-label={`Tirar ${item.label || 'item'}`}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <button type="button" className={styles.add} onClick={add}>Adicionar {addLabel.toLowerCase()}</button>
    </section>
  );
}

type LinkOption = { id: string; label: string; content?: React.ReactNode; href: string };

function LinkSelect({ label, values, options, onChange }: { label: string; values: string[]; options: LinkOption[]; onChange: (values: string[]) => void }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLocaleLowerCase('pt-BR');
  const linked = options.filter((option) => values.includes(option.id));
  const found = term ? options.filter((option) => !values.includes(option.id) && option.label.toLocaleLowerCase('pt-BR').includes(term)).slice(0, 8) : [];
  const few = !term && options.length <= 6 ? options.filter((option) => !values.includes(option.id)) : [];
  return (
    <section className={styles.box} aria-label={label}>
      <h2>{label} <span>{linked.length || ''}</span></h2>
      {linked.map((option) => <div className={styles.link} key={option.id}><Link href={option.href as never}>{option.content ?? option.label}</Link><button type="button" onClick={() => onChange(values.filter((value) => value !== option.id))} aria-label={`Desligar ${option.label}`}>Desligar</button></div>)}
      {options.length > 6 && <input className={styles.linkSearch} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar para ligar" aria-label={`Buscar em ${label}`} />}
      {[...found, ...few].map((option) => <div className={styles.link} key={option.id}><span>{option.content ?? option.label}</span><button type="button" onClick={() => { onChange([...values, option.id]); setQuery(''); }} aria-label={`Ligar ${option.label}`}>Ligar</button></div>)}
      {term && found.length === 0 && <p className={styles.muted}>Nada com esse nome.</p>}
      {options.length === 0 && <p className={styles.muted}>Nada para ligar ainda.</p>}
    </section>
  );
}
