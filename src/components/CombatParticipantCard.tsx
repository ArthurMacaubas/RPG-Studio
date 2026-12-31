'use client';

import { useState } from 'react';
import { Eye, EyeOff, HeartPulse, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import type { CombatParticipant } from '@/types';
import styles from './CombatEncounterPanel.module.css';

export type ParticipantPatch = { hitPointDelta?: number; initiative?: number; isDefeated?: boolean; conditions?: string[]; isVisibleToPlayers?: boolean };

export function CombatParticipantCard({ participant, isCurrent, canRemove, onPatch, onRemove }: { participant: CombatParticipant; isCurrent: boolean; canRemove: boolean; onPatch: (patch: ParticipantPatch) => Promise<boolean>; onRemove: () => void }) {
  const [amount, setAmount] = useState('1');
  const [conditions, setConditions] = useState<string | null>(null);
  const [initiative, setInitiative] = useState<string | null>(null);
  const points = Math.max(0, Math.trunc(Number(amount)) || 0);
  const savedConditions = participant.conditions.join(', ');

  async function saveConditions() {
    if (conditions === null) return;
    const next = conditions.split(',').map((item) => item.trim()).filter(Boolean);
    if (next.join(', ') === savedConditions || await onPatch({ conditions: next })) setConditions(null);
  }

  async function saveInitiative() {
    if (initiative === null) return;
    const next = Math.trunc(Number(initiative));
    if (initiative.trim() && Number.isFinite(next) && next !== participant.initiative) await onPatch({ initiative: next });
    setInitiative(null);
  }

  return <article className={`${styles.participant} ${isCurrent ? styles.participantCurrent : ''} ${participant.isDefeated ? styles.participantDefeated : ''}`} aria-current={isCurrent ? 'step' : undefined}>
    <div className={styles.participantLead}>
      <input className={styles.initiative} type="number" value={initiative ?? participant.initiative} onChange={(event) => setInitiative(event.target.value)} onBlur={() => void saveInitiative()} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} aria-label={`Iniciativa de ${participant.name}`} title="Iniciativa" />
      <div><strong title={participant.name}>{participant.name}</strong>{isCurrent && <small>Na vez</small>}</div>
      <Badge tone={participant.isDefeated ? 'neutral' : participant.kind === 'THREAT' ? 'warning' : 'accent'}>{participant.isDefeated ? 'Derrotado' : participant.kind === 'THREAT' ? 'Ameaça' : 'Personagem'}</Badge>
    </div>
    <div className={styles.participantControls}>
      {participant.currentHp !== null
        ? <div className={styles.hpControl}>
          <HeartPulse size={14} aria-hidden="true" />
          <strong>{participant.currentHp}/{participant.maxHp ?? '—'}</strong>
          <input type="number" min={1} value={amount} onChange={(event) => setAmount(event.target.value)} aria-label={`Pontos para ${participant.name}`} />
          <button type="button" disabled={points === 0} onClick={() => void onPatch({ hitPointDelta: -points })} aria-label={`Aplicar ${points} de dano em ${participant.name}`}>Dano</button>
          <button type="button" disabled={points === 0} onClick={() => void onPatch({ hitPointDelta: points })} aria-label={`Curar ${points} de ${participant.name}`}>Cura</button>
        </div>
        : <button type="button" className={styles.textButton} onClick={() => void onPatch({ isDefeated: !participant.isDefeated })}>{participant.isDefeated ? 'Voltar ao combate' : 'Marcar como derrotado'}</button>}
      <div className={styles.participantTools}>
        <label className={styles.visibilityToggle}><input type="checkbox" checked={participant.isVisibleToPlayers} onChange={(event) => void onPatch({ isVisibleToPlayers: event.target.checked })} />{participant.isVisibleToPlayers ? <Eye size={13} /> : <EyeOff size={13} />} Jogadores veem</label>
        {canRemove && <button type="button" className={styles.iconButton} onClick={onRemove} aria-label={`Retirar ${participant.name} do combate`}><Trash2 size={14} /></button>}
      </div>
    </div>
    <input className={styles.conditions} value={conditions ?? savedConditions} onChange={(event) => setConditions(event.target.value)} onBlur={() => void saveConditions()} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} placeholder="Condições: ferido, atordoado" aria-label={`Condições de ${participant.name}`} />
  </article>;
}
