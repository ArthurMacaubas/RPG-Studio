'use client';

import { useCallback, useState } from 'react';

/** Seleção múltipla da Biblioteca. */
export function useSelection() {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback((ids: string[]) => setSelected(new Set(ids)), []);
  // Sem nada marcado, devolve o mesmo valor para não redesenhar a lista.
  const clear = useCallback(() => setSelected((prev) => prev.size === 0 ? prev : new Set()), []);

  return { selected, toggle, selectAll, clear, count: selected.size };
}
