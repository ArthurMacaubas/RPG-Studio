'use client';

import { useCallback, useEffect, useState } from 'react';

type Stored = { elapsed: number; startedAt: number | null };
const EMPTY: Stored = { elapsed: 0, startedAt: null };

export function elapsedSeconds({ elapsed, startedAt }: Stored, now: number) {
  return elapsed + (startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000)));
}

export function parseTimer(raw: string | null): Stored {
  try {
    const value = JSON.parse(raw ?? '') as Partial<Stored> | null;
    if (typeof value?.elapsed !== 'number' || !Number.isFinite(value.elapsed) || value.elapsed < 0) return EMPTY;
    return { elapsed: value.elapsed, startedAt: typeof value.startedAt === 'number' ? value.startedAt : null };
  } catch {
    return EMPTY;
  }
}

/**
 * Tempo de mesa medido pelo relógio: continua certo ao trocar de página ou bloquear o celular.
 * `spent` é o que as cenas concluídas já somam: aberta em outro aparelho, a contagem parte daí.
 */
export function useTableTimer(sessionId: string, spent = 0) {
  const key = `rpg-studio:tempo-de-mesa:${sessionId}`;
  const [timer, setTimer] = useState<Stored>(EMPTY);
  const [now, setNow] = useState(0);
  const running = timer.startedAt !== null;

  useEffect(() => {
    try { setTimer(parseTimer(localStorage.getItem(key))); } catch { /* Navegador sem armazenamento: vale só nesta página. */ }
    setNow(Date.now());
  }, [key]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const save = useCallback((next: Stored) => {
    setNow(Date.now());
    setTimer(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Idem. */ }
  }, [key]);

  return {
    running,
    elapsed: Math.max(spent, elapsedSeconds(timer, now)),
    toggle: () => save(running ? { elapsed: elapsedSeconds(timer, Date.now()), startedAt: null } : { elapsed: Math.max(spent, timer.elapsed), startedAt: Date.now() }),
    reset: () => save(EMPTY)
  };
}
