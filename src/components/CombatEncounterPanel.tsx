'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { combatApi, filesApi } from '@/lib/api';
import { CombatDraft, draftInput, type DraftRow } from '@/components/CombatDraft';
import { CombatActions, CombatTable, TurnCard, type ParticipantPatch } from '@/components/CombatTable';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Panel } from '@/components/ui/Panel';
import { useAction } from '@/hooks/useAction';
import { useShortcuts } from '@/hooks/useShortcuts';
import type { CampaignFile, CombatEncounter } from '@/types';
import { plural } from '@/lib/plural';
import styles from './CombatEncounterPanel.module.css';

export function CombatEncounterPanel({ campaignId, sessionId }: { campaignId: string; sessionId?: string }) {
  const [encounters, setEncounters] = useState<CombatEncounter[]>([]);
  const [sources, setSources] = useState<CampaignFile[]>([]);
  const [draft, setDraft] = useState<DraftRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState('');
  const [focusAmount, setFocusAmount] = useState(0);
  const run = useAction();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    try {
      const [combatEncounters, characters, npcs, threats] = await Promise.all([
        combatApi.list(campaignId),
        filesApi.list(campaignId, { scope: 'active', type: 'CHARACTER', sort: 'name', direction: 'asc', withData: true }),
        filesApi.list(campaignId, { scope: 'active', type: 'NPC', sort: 'name', direction: 'asc', withData: true }),
        filesApi.list(campaignId, { scope: 'active', type: 'THREAT', sort: 'name', direction: 'asc', withData: true })
      ]);
      setEncounters(combatEncounters);
      setSources([...characters, ...npcs, ...threats]);
      setState('ready');
    } catch {
      setState('error');
    }
  }, [campaignId]);

  useEffect(() => { void load(); }, [load]);

  const current = useMemo(() => encounters.find((encounter) => encounter.status === 'IN_PROGRESS') ?? encounters.find((encounter) => encounter.status === 'NOT_STARTED') ?? null, [encounters]);
  const files = useMemo(() => new Map(sources.map((file) => [file.id, file])), [sources]);
  const ended = useMemo(() => encounters.filter((encounter) => encounter.status === 'ENDED'), [encounters]);

  function replace(updated: CombatEncounter) {
    setEncounters((list) => list.map((encounter) => encounter.id === updated.id ? updated : encounter));
  }

  async function change(work: () => Promise<unknown>, errorTitle: string, successTitle?: string) {
    setBusy(true);
    const done = await run(work, errorTitle, successTitle);
    setBusy(false);
    return done;
  }

  async function createEncounter() {
    const created = await change(async () => {
      const encounter = await combatApi.create(campaignId, { name: name.trim(), sessionId, participants: draftInput(draft) });
      setEncounters((list) => [encounter, ...list]);
    }, 'Não foi possível criar o combate', 'Combate pronto para começar');
    if (created) {
      setDraft([]);
      setName('');
    }
  }

  async function addToCombat(encounter: CombatEncounter) {
    if (await change(async () => replace(await combatApi.addParticipants(campaignId, encounter.id, draftInput(draft))), 'Não foi possível incluir os participantes')) {
      setDraft([]);
      setAdding(false);
    }
  }

  function act(encounter: CombatEncounter, action: 'START' | 'ADVANCE' | 'BACK' | 'END') {
    return change(async () => replace(await combatApi.action(campaignId, encounter.id, action)), 'Ação não concluída');
  }

  async function finish(encounter: CombatEncounter) {
    if (await confirm({ title: 'Encerrar combate?', message: 'Os jogadores deixam de ver a iniciativa. Um combate encerrado não volta a andar.', confirmLabel: 'Encerrar combate' })) await act(encounter, 'END');
  }

  async function remove(encounter: CombatEncounter) {
    if (!(await confirm({ title: 'Apagar combate?', message: `“${encounter.name}” será apagado. As fichas da Biblioteca não mudam.`, confirmLabel: 'Apagar combate' }))) return;
    await change(async () => {
      await combatApi.remove(campaignId, encounter.id);
      setEncounters((list) => list.filter((item) => item.id !== encounter.id));
    }, 'Não foi possível apagar o combate');
  }

  async function removeParticipant(encounter: CombatEncounter, participantId: string, participantName: string) {
    if (!(await confirm({ title: `Retirar ${participantName}?`, message: 'A vida e as condições deste participante neste combate se perdem.', confirmLabel: 'Retirar do combate' }))) return;
    await change(async () => replace(await combatApi.removeParticipant(campaignId, encounter.id, participantId)), 'Não foi possível retirar o participante');
  }

  const running = current?.status === 'IN_PROGRESS';
  const turn = running ? current.participants.find((participant) => participant.turnOrder === current.turnIndex) : undefined;
  const standing = current?.participants.filter((participant) => !participant.isDefeated).length ?? 0;
  const selected = current?.participants.find((participant) => participant.id === picked) ?? turn ?? current?.participants[0];

  // Trocou a vez: a barra de ações passa para quem está jogando.
  useEffect(() => setPicked(''), [turn?.id]);

  function advance() {
    if (current && running && !busy && standing > 0) void act(current, 'ADVANCE');
  }
  useShortcuts({ t: advance, d: () => setFocusAmount((count) => count + 1) });

  if (state === 'loading') return <Panel title="Combate"><p className={styles.loading} role="status">Carregando combate…</p></Panel>;
  if (state === 'error') return <Panel title="Combate"><p className={styles.muted} role="alert">Não foi possível carregar o combate.</p><Button variant="secondary" onClick={() => void load()}>Tentar de novo</Button></Panel>;

  const unnamed = draft.some((row) => !row.name.trim());
  const history = ended.length > 0 && <details className={styles.history}>
    <summary>{plural(ended.length, 'combate encerrado', 'combates encerrados')}</summary>
    <ul>{ended.map((encounter) => <li key={encounter.id}>
      <div><strong>{encounter.name}</strong><small>{[encounter.endedAt && new Date(encounter.endedAt).toLocaleDateString('pt-BR'), plural(encounter.round, 'rodada', 'rodadas'), plural(encounter.participants.filter((participant) => participant.isDefeated).length, 'derrotado', 'derrotados')].filter(Boolean).join(', ')}</small></div>
      <button type="button" className={styles.iconButton} disabled={busy} onClick={() => void remove(encounter)} aria-label={`Apagar ${encounter.name}`}><Trash2 size={14} /></button>
    </li>)}</ul>
  </details>;

  if (!current || !selected) {
    return <Panel title="Combate">
      <form onSubmit={(event) => { event.preventDefault(); void createEncounter(); }}>
        <label className={styles.nameField}>Nome do combate<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Ex.: Confronto no galpão" /></label>
        <CombatDraft sources={sources} rows={draft} onChange={setDraft} />
        <div className={styles.createFooter}>
          <small>{draft.length === 0 ? 'Adicione quem vai lutar. A mesma ameaça pode entrar várias vezes.' : plural(draft.length, 'participante', 'participantes')}</small>
          <Button type="submit" disabled={busy || !name.trim() || draft.length === 0 || unnamed}>Criar combate</Button>
        </div>
      </form>
      {history}
    </Panel>;
  }

  const atStart = current.round <= 1 && !current.participants.some((participant) => !participant.isDefeated && participant.turnOrder < current.turnIndex);
  const position = current.participants.findIndex((participant) => participant.id === turn?.id) + 1;
  const patch = (participantId: string, change: ParticipantPatch) => run(async () => replace(await combatApi.updateParticipant(campaignId, current.id, participantId, change)), 'Participante não atualizado');

  return <>
    <section className={styles.box} aria-labelledby="combat-title">
      <h2 id="combat-title">Combate: {current.name} <span aria-live="polite">{running ? `Rodada ${current.round}, turno ${position} de ${current.participants.length}` : `Pronto, ${plural(current.participants.length, 'participante', 'participantes')}`}</span></h2>
      <CombatTable encounter={current} files={files} selectedId={selected.id} running={running} onSelect={setPicked} onPatch={patch} />
      <CombatActions key={selected.id} participant={selected} canRemove={current.participants.length > 1} focusAmount={focusAmount} onPatch={(change) => patch(selected.id, change)} onRemove={() => void removeParticipant(current, selected.id, selected.name)} />
      <div className={styles.turnBar}>
        <Button variant="secondary" aria-expanded={adding} onClick={() => { setAdding((value) => !value); setDraft([]); }}>{adding ? 'Cancelar' : 'Adicionar'}</Button>
        {running
          ? <>
            <Button variant="ghost" onClick={() => void act(current, 'BACK')} disabled={busy || atStart}>Turno anterior</Button>
            <Button variant="ghost" onClick={() => void finish(current)} disabled={busy}>Encerrar combate</Button>
            <Button onClick={advance} disabled={busy || standing === 0}>Próximo turno <kbd>T</kbd></Button>
          </>
          : <>
            <Button variant="ghost" onClick={() => void remove(current)} disabled={busy}>Apagar</Button>
            <Button onClick={() => void act(current, 'START')} disabled={busy || standing === 0}>Começar combate</Button>
          </>}
      </div>
      {adding && <div className={styles.joinBox}>
        <CombatDraft sources={sources} rows={draft} onChange={setDraft} />
        {draft.length > 0 && <div className={styles.createFooter}><small>{plural(draft.length, 'participante', 'participantes')}</small><Button disabled={busy || unnamed} onClick={() => void addToCombat(current)}>Incluir no combate</Button></div>}
      </div>}
      {history}
    </section>
    {turn && <section className={styles.box}><TurnCard participant={turn} file={files.get(turn.sourceFileId ?? '')} href={turn.sourceFileId ? `/campaigns/${campaignId}/arquivos/${turn.sourceFileId}` : undefined} /></section>}
  </>;
}
