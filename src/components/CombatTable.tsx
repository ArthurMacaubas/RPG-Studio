'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { DiceText, RollButton, RollMode } from '@/components/Rolls';
import { useTable } from '@/components/TableProvider';
import { TypeLabel } from '@/components/TypeLabel';
import { Button } from '@/components/ui/Button';
import type { CampaignFile, CombatEncounter, CombatParticipant, HitPointSnapshot, SheetData, TableRoll } from '@/types';
import { plural } from '@/lib/plural';
import { criticalExpression, parseDice, signed } from '@/lib/dice';
import { attackRoll, CONDITIONS, defenseOf as sheetDefense, proficiencyOf } from '@/lib/sheetRules';
import styles from './CombatEncounterPanel.module.css';

export type ParticipantPatch = { initiative?: number; isDefeated?: boolean; conditions?: string[]; isVisibleToPlayers?: boolean };

const sheetOf = (file?: CampaignFile) => (file?.data ?? {}) as SheetData;
const defenseOf = (file?: CampaignFile) => sheetDefense(sheetOf(file));
export const typeOf = (participant: CombatParticipant) => participant.sourceFile?.type ?? (participant.kind === 'THREAT' ? 'THREAT' : 'CHARACTER');

/** Uma linha por participante. As linhas escolhidas recebem dano, cura e condições pela barra de baixo. */
export function CombatTable({ encounter, files, selectedIds, running, onSelect, onPatch }: { encounter: CombatEncounter; files: Map<string, CampaignFile>; selectedIds: string[]; running: boolean; onSelect: (id: string) => void; onPatch: (id: string, patch: ParticipantPatch) => Promise<boolean> }) {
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
              <tr key={participant.id} className={`${current ? styles.current : ''} ${selectedIds.includes(participant.id) ? styles.selected : ''} ${participant.isDefeated ? styles.defeated : ''}`} aria-current={current ? 'step' : undefined} onClick={() => onSelect(participant.id)}>
                <td><Initiative participant={participant} onPatch={(initiative) => onPatch(participant.id, { initiative })} /></td>
                <td>
                  <button type="button" className={styles.pick} aria-pressed={selectedIds.includes(participant.id)} onClick={(event) => { event.stopPropagation(); onSelect(participant.id); }}>
                    <TypeLabel type={typeOf(participant)}>{participant.name}</TypeLabel>
                  </button>
                  {participant.conditions.length > 0 && <small className={styles.under}>{participant.conditions.join(', ')}</small>}
                </td>
                <td>{currentHp === null ? <span className={styles.muted}>{participant.isDefeated ? 'Derrotado' : 'Não definida'}</span> : <span className={styles.hp}><i aria-hidden="true"><b className={share !== null && share <= 50 ? styles.low : ''} style={{ width: `${share ?? 100}%` }} /></i><strong>{currentHp}{maxHp !== null && `/${maxHp}`}</strong></span>}</td>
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
  return <input className={styles.initiative} type="number" value={draft ?? (participant.initiative || '')} placeholder="falta" onClick={(event) => event.stopPropagation()} onChange={(event) => setDraft(event.target.value)} onBlur={() => void save()} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} aria-label={`Iniciativa de ${participant.name}`} />;
}

export type Undo = { text: string; snapshots: HitPointSnapshot[] };

/** Ações sobre quem está escolhido: um alvo, ou vários de uma vez. */
export function CombatActions({ targets, several, canRemove, focusAmount, rolled, undo, onSeveral, onHit, onUndo, onPatch, onRemove }: {
  targets: CombatParticipant[];
  several: boolean;
  canRemove: boolean;
  focusAmount: number;
  /** Dano rolado no cartão do turno: entra sozinho no campo. */
  rolled: { value: number; id: string } | null;
  undo: Undo | null;
  onSeveral: () => void;
  onHit: (changes: { participantId: string; hitPointDelta: number }[], text: string) => Promise<boolean>;
  onUndo: () => void;
  onPatch: (patch: ParticipantPatch) => Promise<boolean>;
  onRemove: () => void;
}) {
  const { system } = useTable();
  const listId = useId();
  const [amount, setAmount] = useState(rolled ? String(Math.max(0, rolled.value)) : '');
  const [condition, setCondition] = useState('');
  const [turns, setTurns] = useState('');
  const [halved, setHalved] = useState<string[]>([]);
  const amountRef = useRef<HTMLInputElement>(null);
  const points = Math.max(0, Math.trunc(Number(amount)) || 0);
  const participant = several ? undefined : targets[0];
  const hittable = targets.filter((target) => target.currentHp !== null);
  const name = participant?.name ?? (targets.length ? plural(targets.length, 'alvo', 'alvos') : rolled ? `${rolled.value} de dano` : 'Nenhum alvo');

  useEffect(() => { if (focusAmount) amountRef.current?.focus(); }, [focusAmount]);
  useEffect(() => { if (rolled) setAmount(String(Math.max(0, rolled.value))); }, [rolled]);

  async function hit(sign: 1 | -1) {
    if (!points || hittable.length === 0) return;
    const changes = hittable.map((target) => ({ participantId: target.id, hitPointDelta: sign * (several && sign < 0 && halved.includes(target.id) ? Math.floor(points / 2) : points) }));
    if (await onHit(changes, `${sign < 0 ? 'Dano' : 'Cura'} de ${points} em ${name}`)) { setAmount(''); setHalved([]); }
  }
  async function addCondition(event: React.FormEvent) {
    event.preventDefault();
    if (!participant) return;
    const rounds = Math.max(0, Math.trunc(Number(turns)) || 0);
    const bare = (text: string) => text.replace(/ \(\d+\)$/, '');
    const added = condition.split(',').map((item) => item.trim()).filter(Boolean).map((item) => rounds && bare(item) === item ? `${item} (${rounds})` : item);
    const kept = participant.conditions.filter((item) => !added.some((next) => bare(next) === bare(item)));
    if (added.length && await onPatch({ conditions: [...kept, ...added] })) { setCondition(''); setTurns(''); }
  }

  const canDefeat = participant && (participant.currentHp === null || participant.isDefeated || (participant.currentHp === 0 && typeOf(participant) === 'CHARACTER'));
  return (
    <div className={styles.actions} role="group" aria-label={`Ações para ${name}`}>
      <b>{name}</b>
      {hittable.length > 0 && <form onSubmit={(event) => { event.preventDefault(); void hit(-1); }}>
        <input ref={amountRef} type="number" min={1} inputMode="numeric" value={amount} placeholder="0" onChange={(event) => setAmount(event.target.value)} aria-label={`Pontos para ${name}`} />
        <Button type="submit" variant="secondary" disabled={!points}>Dano</Button>
        <Button variant="secondary" disabled={!points} onClick={() => void hit(1)}>Cura</Button>
      </form>}
      <Button variant="ghost" aria-pressed={several} onClick={onSeveral}>Vários alvos</Button>
      {targets.length === 0 && <span className={styles.muted} role="status">{several ? 'Escolha os alvos na tabela.' : 'Escolha na tabela quem recebe.'}</span>}
      {several && hittable.map((target) => <button key={target.id} type="button" className={styles.tag} aria-pressed={halved.includes(target.id)} title="Quem passou no teste leva metade" onClick={() => setHalved((list) => list.includes(target.id) ? list.filter((id) => id !== target.id) : [...list, target.id])}>{target.name}: {halved.includes(target.id) ? 'metade' : 'dano inteiro'}</button>)}
      {canDefeat && <Button variant="secondary" onClick={() => void onPatch({ isDefeated: !participant.isDefeated })}>{participant.isDefeated ? 'Voltar ao combate' : 'Marcar como derrotado'}</Button>}
      {participant && <>
        <form onSubmit={(event) => void addCondition(event)}>
          <input className={styles.conditionInput} list={listId} value={condition} onChange={(event) => setCondition(event.target.value)} placeholder="Condição nova" aria-label={`Condição para ${participant.name}`} />
          <datalist id={listId}>{CONDITIONS[system].map((item) => <option key={item} value={item} />)}</datalist>
          <input type="number" min={1} max={99} value={turns} onChange={(event) => setTurns(event.target.value)} placeholder="turnos" aria-label="Duração em turnos, se tiver" title="Conta no fim do turno de quem tem a condição" />
          <Button type="submit" variant="secondary" disabled={!condition.trim()}>Aplicar</Button>
        </form>
        {participant.conditions.map((item) => <button key={item} type="button" className={styles.tag} title="Tirar condição" aria-label={`Tirar ${item} de ${participant.name}`} onClick={() => void onPatch({ conditions: participant.conditions.filter((value) => value !== item) })}>{item} ×</button>)}
        <Button variant="ghost" aria-pressed={participant.isVisibleToPlayers} icon={participant.isVisibleToPlayers ? <Eye size={16} /> : <EyeOff size={16} />} onClick={() => void onPatch({ isVisibleToPlayers: !participant.isVisibleToPlayers })}>{participant.isVisibleToPlayers ? 'Jogadores veem' : 'Oculto dos jogadores'}</Button>
        {canRemove && <Button variant="ghost" onClick={onRemove}>Retirar</Button>}
      </>}
      {undo && <p className={styles.undo} role="status">{undo.text}. <button type="button" onClick={onUndo}>Desfazer</button></p>}
    </div>
  );
}

/** O que a ficha de quem está na vez faz, sem sair da mesa. O dano rolado vai para o campo de dano. */
export function TurnCard({ participant, file, href, onDamage }: { participant: CombatParticipant; file?: CampaignFile; href?: string; onDamage: (roll: TableRoll) => void }) {
  const { system } = useTable();
  const sheet = sheetOf(file);
  const { combat, abilities = [], attacks = [] } = sheet;
  const rows = ([['Defesa', defenseOf(file)], ['Deslocamento', combat?.movement && `${combat.movement} m`], ['Proficiência', system === 'DND_5E' && file && signed(proficiencyOf(sheet))]] as const).filter(([, value]) => value);
  const label = (text: string) => `${participant.name}: ${text}`;
  const onRolled = (roll: TableRoll) => { if (!roll.dice.some((die) => die.sides === 20)) onDamage(roll); };
  return (
    <>
      <h2>Turno atual: {participant.name} {href && <a href={href} target="_blank" rel="noreferrer">Abrir ficha</a>}</h2>
      <dl className={styles.facts}>
        {rows.map(([title, value]) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
        {attacks.map((attack) => <div key={attack.id}><dt>{attack.name}</dt><dd>
          <RollButton expression={attackRoll(system, sheet, attack)} label={label(attack.name)}>Atacar</RollButton>{' '}
          {attack.damage && (parseDice(attack.damage)
            ? <><RollButton expression={attack.damage} label={label(`dano de ${attack.name}`)} onRolled={onDamage}>Dano {attack.damage}</RollButton>{' '}<RollButton expression={criticalExpression(attack.damage)} label={label(`crítico de ${attack.name}`)} onRolled={onDamage}>Crítico</RollButton></>
            : <>Dano <DiceText text={attack.damage} label={label(`dano de ${attack.name}`)} onRolled={onRolled} /></>)}
          {attack.notes && <> {attack.notes}</>}
        </dd></div>)}
        {abilities.map((ability) => <div key={ability.id}><dt>{ability.name}</dt><dd>{ability.description ? <DiceText text={ability.description} label={label(ability.name)} onRolled={onRolled} /> : ability.uses ? `${ability.uses} usos` : 'sem descrição'}</dd></div>)}
      </dl>
      {rows.length + abilities.length + attacks.length === 0 && <p className={styles.muted}>{file ? 'A ficha não tem defesa, ataques nem habilidades preenchidas.' : 'Este participante não tem ficha.'}</p>}
      {file && <div className={styles.turnBar}><RollMode /></div>}
    </>
  );
}
