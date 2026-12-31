'use client';

import { useEffect, useRef, useState } from 'react';
import { useTable } from '@/components/TableProvider';
import { Button } from '@/components/ui/Button';
import { useAction } from '@/hooks/useAction';
import { combatApi, tableApi } from '@/lib/api';
import type { PlayerCombatView } from '@/types';
import styles from './PlayerCombatPanel.module.css';

/** O combate do lado do jogador: rola a própria iniciativa, vê a ordem e passa a vez. */
export function PlayerCombatPanel({ campaignId }: { campaignId: string }) {
  const { pulse, isOwner, show, refresh } = useTable();
  const [preview, setPreview] = useState<PlayerCombatView | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useAction();
  const encounter = isOwner ? preview : pulse?.encounter ?? null;
  const waiting = pulse?.waitingInitiative;
  const turn = encounter?.participants.find((participant) => participant.isCurrentTurn);
  const isMine = Boolean(turn?.isOwn);

  // O Mestre abre esta tela para conferir o que os jogadores enxergam.
  const stamp = pulse?.combatStamp;
  useEffect(() => {
    if (isOwner) combatApi.playerView(campaignId).then((view) => setPreview(view.encounter)).catch(() => undefined);
  }, [campaignId, isOwner, stamp]);

  // Quem está com o celular na mão, em outra aba, percebe que chegou a vez.
  const alerted = useRef('');
  const turnKey = isMine ? `${encounter?.id}-${encounter?.round}-${turn?.id}` : '';
  useEffect(() => {
    if (!turnKey) return;
    if (alerted.current !== turnKey) navigator.vibrate?.(200);
    alerted.current = turnKey;
    const title = document.title;
    document.title = 'É a sua vez!';
    return () => { document.title = title; };
  }, [turnKey]);

  async function act(work: () => Promise<unknown>, error: string) {
    setBusy(true);
    await run(async () => { await work(); await refresh(); }, error);
    setBusy(false);
  }

  return <>
    {waiting && <section className={styles.call} aria-label="Iniciativa">
      <p><strong>Vai começar: {waiting.combat}</strong> Role a iniciativa de {waiting.name}.</p>
      <Button disabled={busy} onClick={() => void act(async () => show(await tableApi.rollInitiative(campaignId)), 'Iniciativa não rolada')}>Rolar iniciativa</Button>
    </section>}
    {encounter && <section className={styles.panel} aria-label="Combate em andamento">
      <h2>Combate: {encounter.name} <span>Rodada {encounter.round}</span></h2>
      <div className={styles.turn} role="status">{isMine && turn && <><strong>É a sua vez, {turn.name}</strong><Button disabled={busy} onClick={() => void act(() => tableApi.passTurn(campaignId), 'A vez não passou')}>Passar a vez</Button></>}</div>
      <ol>
        {encounter.participants.map((participant) => (
          <li key={participant.id} className={`${participant.isCurrentTurn ? styles.current : ''} ${participant.isDefeated ? styles.defeated : ''}`} aria-current={participant.isCurrentTurn ? 'step' : undefined}>
            <b>{participant.initiative}</b>
            <span className={styles.name}>{participant.name}{participant.ownHp && participant.conditions.length > 0 && <small>{participant.conditions.join(', ')}</small>}</span>
            {participant.ownHp && <strong>{participant.ownHp.currentHp}{participant.ownHp.maxHp !== null && `/${participant.ownHp.maxHp}`} de vida</strong>}
            {participant.isDefeated ? <span className={styles.out}>Fora de combate</span> : participant.isCurrentTurn && <em>Na vez</em>}
          </li>
        ))}
      </ol>
    </section>}
  </>;
}
