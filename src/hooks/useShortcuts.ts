'use client';

import { useEffect, useRef } from 'react';
import { isPlainKey } from '@/lib/shortcuts';

/** Atalhos de uma tecla da tela aberta. A chave é a tecla em minúscula; `' '` é a barra de espaço. */
export function useShortcuts(shortcuts: Record<string, () => void>) {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = latest.current[event.key.toLowerCase()];
      if (!action || !isPlainKey(event)) return;
      // A barra de espaço e o Enter continuam acionando o botão ou link em foco.
      if ([' ', 'enter'].includes(event.key.toLowerCase()) && (event.target as HTMLElement).closest('button, a, summary, [role="button"], [tabindex="0"]')) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
