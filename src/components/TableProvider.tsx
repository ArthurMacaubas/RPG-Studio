'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RollResult } from '@/components/Rolls';
import { useToast } from '@/components/ui/ToastProvider';
import { tableApi } from '@/lib/api';
import { withMode, type DiceMode } from '@/lib/dice';
import type { SystemType, TablePulse, TableRoll } from '@/types';
import styles from './Rolls.module.css';

type Table = {
  system: SystemType;
  isOwner: boolean;
  pulse: TablePulse | null;
  rolls: TableRoll[];
  /** Vale só para o próximo teste. */
  mode: DiceMode;
  setMode: (mode: DiceMode) => void;
  secret: boolean;
  setSecret: (secret: boolean) => void;
  trayOpen: boolean;
  setTrayOpen: (open: boolean) => void;
  roll: (expression: string, label?: string) => Promise<TableRoll | null>;
  show: (roll: TableRoll) => void;
  refresh: () => Promise<void>;
};

const TableContext = createContext<Table | null>(null);
const KEPT = 30;
const COMBAT_PACE = 4_000;
const TABLE_PACE = 12_000;
const AWAY_PACE = 30_000;
/** Uma aba esquecida aberta para de consultar o servidor. */
const IDLE_AFTER = 10 * 60_000;
const RESULT_TIME = 7_000;

function merge(current: TableRoll[], next: TableRoll[]) {
  const all = new Map([...current, ...next].map((roll) => [roll.id, roll]));
  return [...all.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, KEPT);
}

/** A mesa em comum: dados rolados por todos e o que mudou no combate e nas fichas. */
export function TableProvider({ campaignId, system, isOwner, children }: { campaignId: string; system: SystemType; isOwner: boolean; children: ReactNode }) {
  const { toast } = useToast();
  const pathname = usePathname() ?? '';
  const [pulse, setPulse] = useState<TablePulse | null>(null);
  const [rolls, setRolls] = useState<TableRoll[]>([]);
  const [shown, setShown] = useState<TableRoll | null>(null);
  const [mode, setMode] = useState<DiceMode>('normal');
  const [secret, setSecretState] = useState(isOwner);
  const [trayOpen, setTrayOpen] = useState(false);
  const last = useRef('');
  const known = useRef<Set<string> | null>(null);
  const activeAt = useRef(Date.now());
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++request.current;
    try {
      const next = await tableApi.pulse(campaignId);
      if (current !== request.current) return;
      const text = JSON.stringify(next);
      if (text === last.current) return;
      last.current = text;
      setPulse(next);
      setRolls((list) => merge(list, next.rolls));
      const fresh = known.current && next.rolls.find((roll) => !known.current!.has(roll.id));
      known.current = new Set([...(known.current ?? []), ...next.rolls.map((roll) => roll.id)]);
      if (fresh) setShown(fresh);
    } catch { /* Uma falha momentânea não apaga o que está na tela. */ }
  }, [campaignId]);

  const atTable = /\/(sala|jogador)$/.test(pathname);
  const pace = !atTable && !trayOpen ? AWAY_PACE : pulse?.inCombat ? COMBAT_PACE : TABLE_PACE;
  useEffect(() => {
    const load = () => { if (!document.hidden && Date.now() - activeAt.current < IDLE_AFTER) void refresh(); };
    const onActive = () => {
      const wasIdle = Date.now() - activeAt.current >= IDLE_AFTER;
      activeAt.current = Date.now();
      if (wasIdle) load();
    };
    const onVisible = () => { if (!document.hidden) { activeAt.current = Date.now(); load(); } };
    load();
    const timer = window.setInterval(load, pace);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pointerdown', onActive);
    window.addEventListener('keydown', onActive);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pointerdown', onActive);
      window.removeEventListener('keydown', onActive);
    };
  }, [pace, refresh]);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(null), RESULT_TIME);
    return () => window.clearTimeout(timer);
  }, [shown]);

  const storageKey = `rpg:rolagem-escondida:${campaignId}`;
  useEffect(() => { try { if (isOwner) setSecretState(localStorage.getItem(storageKey) !== 'nao'); } catch { /* sem armazenamento */ } }, [isOwner, storageKey]);
  const setSecret = useCallback((next: boolean) => {
    setSecretState(next);
    try { localStorage.setItem(storageKey, next ? 'sim' : 'nao'); } catch { /* sem armazenamento */ }
  }, [storageKey]);

  const show = useCallback((roll: TableRoll) => {
    known.current?.add(roll.id);
    setRolls((list) => merge(list, [roll]));
    setShown(roll);
  }, []);

  const roll = useCallback(async (expression: string, label?: string) => {
    const final = withMode(expression, mode);
    if (final !== expression) setMode('normal');
    try {
      const result = await tableApi.roll(campaignId, { expression: final, label, secret });
      show(result);
      return result;
    } catch (error) {
      toast({ tone: 'error', title: 'Dados não rolados', message: error instanceof Error ? error.message : 'Tente de novo.' });
      return null;
    }
  }, [campaignId, mode, secret, show, toast]);

  const value = useMemo(() => ({ system, isOwner, pulse, rolls, mode, setMode, secret, setSecret, trayOpen, setTrayOpen, roll, show, refresh }), [system, isOwner, pulse, rolls, mode, secret, setSecret, trayOpen, roll, show, refresh]);
  return (
    <TableContext.Provider value={value}>
      {children}
      <div className={styles.result} role="status">{shown && !trayOpen && <button type="button" key={shown.id} onClick={() => setShown(null)} title="Fechar"><RollResult roll={shown} /></button>}</div>
    </TableContext.Provider>
  );
}

export function useTable() {
  const table = useContext(TableContext);
  if (!table) throw new Error('useTable precisa estar dentro de TableProvider.');
  return table;
}
