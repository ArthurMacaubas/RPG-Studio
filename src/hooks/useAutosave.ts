'use client';

import { useEffect, useRef, useState } from 'react';
import { createAutosaver, type Autosaver, type AutosaveStatus } from '@/lib/autosaver';

/** Salvamento automático que também grava ao sair da tela e avisa se ainda há algo por salvar. */
export function useAutosave<Patch extends object>(save: (patch: Patch) => Promise<unknown>) {
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const latestSave = useRef(save);
  latestSave.current = save;
  const saverRef = useRef<Autosaver<Patch> | null>(null);
  saverRef.current ??= createAutosaver<Patch>({ save: (patch) => latestSave.current(patch), onStatus: setStatus });
  const saver = saverRef.current;

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void saver.flush(); };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!saver.isDirty()) return;
      void saver.flush();
      event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      void saver.flush();
    };
  }, [saver]);

  return { saver, status };
}
