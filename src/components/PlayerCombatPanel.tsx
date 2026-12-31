'use client';

import { useEffect, useState } from 'react';
import { combatApi } from '@/lib/api';
import type { PlayerCombatView } from '@/types';
import styles from './PlayerCombatPanel.module.css';

export function PlayerCombatPanel({ campaignId }: { campaignId: string }) {
  const [encounter, setEncounter] = useState<PlayerCombatView | null>(null);
  const inCombat = encounter !== null;

  useEffect(() => {
    let latest = 0;
    const load = () => {
      if (document.hidden) return;
      const current = ++latest;
      combatApi.playerView(campaignId)
        .then(({ encounter: activeEncounter }) => { if (current === latest) setEncounter(activeEncounter); })
        .catch(() => undefined); // Uma falha momentânea não apaga o combate da tela.
    };
    load();
    // Atualiza sozinho só durante um combate; fora dele, ao voltar para a página.
    const timer = inCombat ? setInterval(load, 15000) : null;
    document.addEventListener('visibilitychange', load);
    return () => {
      latest = -1;
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [campaignId, inCombat]);

  if (!encounter) return null;

  return (
    <section className={styles.panel} aria-label="Combate em andamento">
      <h2>Combate: {encounter.name} <span>Rodada {encounter.round}</span></h2>
      <ol>
        {encounter.participants.map((participant) => (
          <li key={participant.id} className={participant.isCurrentTurn ? styles.current : ''} aria-current={participant.isCurrentTurn ? 'step' : undefined}>
            <b>{participant.initiative}</b>
            <span className={styles.name}>{participant.name}{participant.ownHp && participant.conditions.length > 0 && <small>{participant.conditions.join(', ')}</small>}</span>
            {participant.ownHp && <strong>{participant.ownHp.currentHp}{participant.ownHp.maxHp !== null && `/${participant.ownHp.maxHp}`} de vida</strong>}
            {participant.isCurrentTurn && <em>Na vez</em>}
          </li>
        ))}
      </ol>
    </section>
  );
}
