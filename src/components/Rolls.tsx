'use client';

import { Fragment, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Dices, X } from 'lucide-react';
import { useTable } from '@/components/TableProvider';
import { Button } from '@/components/ui/Button';
import { parseDice, plus, signed, splitDice, type DiceMode } from '@/lib/dice';
import type { TableRoll } from '@/types';
import barStyles from './Bar.module.css';
import styles from './Rolls.module.css';

const QUICK = [4, 6, 8, 10, 12, 20, 100];

export function RollResult({ roll }: { roll: TableRoll }) {
  const special = roll.natural === 20 ? styles.best : roll.natural === 1 ? styles.worst : '';
  return (
    <span className={`${styles.roll} ${special}`}>
      <b>{roll.total}</b>
      <span>
        <strong>{roll.label ?? roll.expression}</strong>
        <small>{roll.by}{roll.secret && ' (escondido)'}: {roll.dice.slice(0, 24).map((die, index) => <Fragment key={index}>{index > 0 && ', '}{die.kept ? die.value : <s>{die.value}</s>}</Fragment>)}{roll.dice.length > 24 && ' e outros'}{roll.modifier !== 0 && ` ${signed(roll.modifier)}`}{roll.natural === 20 ? '. 20 natural' : roll.natural === 1 ? '. 1 natural' : ''}</small>
      </span>
    </span>
  );
}

export function RollList({ limit }: { limit?: number }) {
  const { rolls } = useTable();
  if (rolls.length === 0) return <p className={styles.empty}>As rolagens da mesa aparecem aqui.</p>;
  return <ol className={styles.list} tabIndex={0} aria-label="Últimas rolagens">{rolls.slice(0, limit).map((roll) => <li key={roll.id}><RollResult roll={roll} /><time dateTime={roll.createdAt}>{new Date(roll.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time></li>)}</ol>;
}

export function RollButton({ expression, label, children, className = '', disabled, onRolled }: { expression: string; label: string; children?: ReactNode; className?: string; disabled?: boolean; onRolled?: (roll: TableRoll) => void }) {
  const { roll } = useTable();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const result = await roll(expression, label);
    setBusy(false);
    if (result) onRolled?.(result);
  }
  return <button type="button" className={`${styles.button} ${className}`} disabled={busy || disabled} title={`Rolar ${expression}`} aria-label={children ? undefined : `Rolar ${label}`} onClick={() => void run()}>{children ?? <Dices size={14} aria-hidden="true" />}</button>;
}

/** Texto em que “2d8+4” e “+7 para acertar” viram botões. */
export function DiceText({ text, label, onRolled }: { text: string; label: string; onRolled?: (roll: TableRoll) => void }) {
  return <>{splitDice(text).map((part, index) => part.roll ? <RollButton key={index} className={styles.inline} expression={part.roll} label={label} onRolled={onRolled}>{part.text}</RollButton> : <Fragment key={index}>{part.text}</Fragment>)}</>;
}

/** Vantagem e desvantagem do próximo teste. No Ordem Paranormal, um dado a mais ou a menos. */
export function RollMode() {
  const { mode, setMode, system } = useTable();
  const options: [DiceMode, string][] = [['disadvantage', system === 'ORDEM_PARANORMAL' ? '−1 dado' : 'Desvantagem'], ['normal', 'Normal'], ['advantage', system === 'ORDEM_PARANORMAL' ? '+1 dado' : 'Vantagem']];
  return <div className={styles.mode} role="group" aria-label="Próximo teste">{options.map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}</div>;
}

export function DiceButton() {
  const { trayOpen, setTrayOpen } = useTable();
  return <button type="button" className={`${barStyles.tool} ${trayOpen ? barStyles.toolActive : ''}`} onClick={() => setTrayOpen(!trayOpen)} aria-expanded={trayOpen} aria-controls="dados"><Dices size={18} aria-hidden="true" />Dados</button>;
}

export function DiceTray() {
  const { trayOpen, setTrayOpen, roll, secret, setSecret, isOwner } = useTable();
  const [text, setText] = useState('');
  const [count, setCount] = useState(1);
  const [bonus, setBonus] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const invalid = Boolean(text.trim()) && !parseDice(text);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim() && !invalid) void roll(text);
  }
  const step = (label: string, value: number, set: (value: number) => void, min: number, max: number) => (
    <div className={styles.step} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" onClick={() => set(Math.max(min, value - 1))} aria-label={`${label}: menos um`}>−</button>
      <output>{value}</output>
      <button type="button" onClick={() => set(Math.min(max, value + 1))} aria-label={`${label}: mais um`}>+</button>
    </div>
  );

  return (
    <aside id="dados" className={styles.tray} hidden={!trayOpen} aria-label="Dados" onKeyDown={(event) => { if (event.key === 'Escape') setTrayOpen(false); }}>
      <div className={styles.head}><h2>Dados</h2><button type="button" onClick={() => setTrayOpen(false)} aria-label="Fechar os dados"><X size={18} /></button></div>
      <div className={styles.steps}>{step('Quantos', count, setCount, 1, 20)}{step('Bônus', bonus, setBonus, -30, 30)}</div>
      <div className={styles.quick}>{QUICK.map((sides) => <button key={sides} type="button" onClick={() => void roll(plus(`${count}d${sides}`, bonus))}>d{sides}</button>)}</div>
      <form className={styles.free} onSubmit={submit}>
        <input ref={input} value={text} maxLength={80} onChange={(event) => setText(event.target.value)} placeholder="Ou escreva: 2d6+3" aria-label="Dados para rolar" aria-invalid={invalid} />
        <Button type="submit" variant="secondary" disabled={!text.trim() || invalid}>Rolar</Button>
      </form>
      <RollMode />
      <label className={styles.secret}><input type="checkbox" checked={secret} onChange={(event) => setSecret(event.target.checked)} />{isOwner ? 'Só eu vejo' : 'Só o Mestre e eu vemos'}</label>
      <RollList />
    </aside>
  );
}
