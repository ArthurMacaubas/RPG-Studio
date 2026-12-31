'use client';

import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { TypeLabel } from '@/components/TypeLabel';
import { Button } from '@/components/ui/Button';
import type { CampaignFile, CombatEncounter, CombatParticipant, SheetData } from '@/types';
import styles from './CombatEncounterPanel.module.css';

export type ParticipantPatch = { hitPointDelta?: number; initiative?: number; isDefeated?: boolean; conditions?: string[]; isVisibleToPlayers?: boolean };

const sheetOf = (file?: CampaignFile) => (file?.data ?? {}) as SheetData;
const defenseOf = (file?: CampaignFile) => sheetOf(file).combat?.defense ?? sheetOf(file).attributes?.ac;
export const typeOf = (participant: CombatParticipant) => participant.sourceFile?.type ?? (participant.kind === 'THREAT' ? 'THREAT' : 'CHARACTER');

/** Uma linha por participante. A linha escolhida recebe dano, cura e condições pela barra de baixo. */
export function CombatTable({ encounter, files, selectedId, running, onSelect, onPatch }: { encounter: CombatEncounter; files: Map<string, CampaignFile>; selectedId: string; running: boolean; onSelect: (id: string) => void; onPatch: (id: string, patch: ParticipantPatch) => Promise<boolean> }) {
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead><tr><th className={styles.init}>Inic.</th><th>Participante</th><th className={styles.life}>Vida</th><th className={styles.def}>Defesa</th><th className={styles.cond}>Condições</th></tr></thead>
        <tbody>
          {encounter.participants.map((participant) => {
            const current = running && participant.turnOrder === encounter.turnIndex;
            const { currentHp, maxHp } = participant;
            const share = currentHp === null || !maxHp ? null : Math.min(100, (currentHp / maxHp) * 100);
            return (
              <tr key={participant.id} className={`${current ? styles.current : ''} ${participant.id === selectedId ? styles.selected : ''} ${participant.isDefeated ? styles.defeated : ''}`} aria-current={current ? 'step' : undefined} onClick={() => onSelect(participant.id)}>
                <td><Initiative participant={participant} onPatch={(initiative) => onPatch(participant.id, { initiative })} /></td>
                <td>
                  <button type="button" className={styles.pick} aria-pressed={participant.id === selectedId} onClick={() => onSelect(participant.id)}>
                    <TypeLabel type={typeOf(participant)}>{participant.name}</TypeLabel>
                  </button>
                  {participant.conditions.length > 0 && <small className={styles.under}>{participant.conditions.join(', ')}</small>}
                </td>
                <td>{currentHp === null ? <span className={styles.muted}>{participant.isDefeated ? 'Derrotado' : 'Sem vida'}</span> : <span className={styles.hp}><i aria-hidden="true"><b className={share !== null && share <= 50 ? styles.low : ''} style={{ width: `${share ?? 100}%` }} /></i><strong>{currentHp}{maxHp !== null && `/${maxHp}`}</strong></span>}</td>
                <td className={styles.def}>{defenseOf(files.get(participant.sourceFileId ?? '')) ?? <span className={styles.muted}>sem</span>}</td>
                <td className={styles.cond}>{participant.conditions.length ? participant.conditions.map((condition) => <span key={condition} className={styles.tag}>{condition}</span>) : <span className={styles.muted}>nenhuma</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Initiative({ participant, onPatch }: { participant: CombatParticipant; onPatch: (value: number) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  async function save() {
    if (draft === null) return;
    const next = Math.trunc(Number(draft));
    if (draft.trim() && Number.isFinite(next) && next !== participant.initiative) await onPatch(next);
    setDraft(null);
  }
  return <input className={styles.initiative} type="number" value={draft ?? participant.initiative} onChange={(event) => setDraft(event.target.value)} onBlur={() => void save()} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} aria-label={`Iniciativa de ${participant.name}`} />;
}

/** Ações sobre o participante escolhido. */
export function CombatActions({ participant, canRemove, focusAmount, onPatch, onRemove }: { participant: CombatParticipant; canRemove: boolean; focusAmount: number; onPatch: (patch: ParticipantPatch) => Promise<boolean>; onRemove: () => void }) {
  const [amount, setAmount] = useState('');
  const [condition, setCondition] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);
  const points = Math.max(0, Math.trunc(Number(amount)) || 0);

  useEffect(() => { if (focusAmount) amountRef.current?.focus(); }, [focusAmount]);

  async function hit(sign: 1 | -1) {
    if (points && await onPatch({ hitPointDelta: sign * points })) setAmount('');
  }
  async function addCondition(event: React.FormEvent) {
    event.preventDefault();
    const added = condition.split(',').map((item) => item.trim()).filter((item) => item && !participant.conditions.includes(item));
    if (added.length && await onPatch({ conditions: [...participant.conditions, ...added] })) setCondition('');
  }

  return (
    <div className={styles.actions} role="group" aria-label={`Ações para ${participant.name}`}>
      <b>{participant.name}</b>
      {participant.currentHp !== null
        ? <form onSubmit={(event) => { event.preventDefault(); void hit(-1); }}>
          <input ref={amountRef} type="number" min={1} inputMode="numeric" value={amount} placeholder="0" onChange={(event) => setAmount(event.target.value)} aria-label={`Pontos para ${participant.name}`} />
          <Button type="submit" variant="secondary" disabled={!points}>Dano</Button>
          <Button variant="secondary" disabled={!points} onClick={() => void hit(1)}>Cura</Button>
        </form>
        : <Button variant="secondary" onClick={() => void onPatch({ isDefeated: !participant.isDefeated })}>{participant.isDefeated ? 'Voltar ao combate' : 'Marcar como derrotado'}</Button>}
      <form onSubmit={(event) => void addCondition(event)}>
        <input className={styles.conditionInput} value={condition} onChange={(event) => setCondition(event.target.value)} placeholder="Condição nova" aria-label={`Condição para ${participant.name}`} />
        <Button type="submit" variant="secondary" disabled={!condition.trim()}>Aplicar</Button>
      </form>
      {participant.conditions.map((item) => <button key={item} type="button" className={styles.tag} title="Tirar condição" aria-label={`Tirar ${item} de ${participant.name}`} onClick={() => void onPatch({ conditions: participant.conditions.filter((value) => value !== item) })}>{item} ×</button>)}
      <Button variant="ghost" aria-pressed={participant.isVisibleToPlayers} icon={participant.isVisibleToPlayers ? <Eye size={16} /> : <EyeOff size={16} />} onClick={() => void onPatch({ isVisibleToPlayers: !participant.isVisibleToPlayers })}>{participant.isVisibleToPlayers ? 'Jogadores veem' : 'Oculto dos jogadores'}</Button>
      {canRemove && <Button variant="ghost" onClick={onRemove}>Retirar</Button>}
    </div>
  );
}

/** O que a ficha de quem está na vez diz, sem sair da mesa. */
export function TurnCard({ participant, file, href }: { participant: CombatParticipant; file?: CampaignFile; href?: string }) {
  const { combat, abilities = [] } = sheetOf(file);
  const rows = ([['Defesa', defenseOf(file)], ['Deslocamento', combat?.movement && `${combat.movement} m`], ['Proficiência', combat?.proficiency]] as const).filter(([, value]) => value);
  return (
    <>
      <h2>Turno atual: {participant.name} {href && <a href={href} target="_blank" rel="noreferrer">Abrir ficha</a>}</h2>
      <dl className={styles.facts}>
        {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {abilities.slice(0, 6).map((ability) => <div key={ability.id}><dt>{ability.name}</dt><dd>{ability.description || (ability.uses ? `${ability.uses} usos` : 'sem descrição')}</dd></div>)}
      </dl>
      {rows.length + abilities.length === 0 && <p className={styles.muted}>{file ? 'A ficha não tem defesa nem habilidades preenchidas.' : 'Este participante não tem ficha.'}</p>}
    </>
  );
}
