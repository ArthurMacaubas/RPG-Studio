export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

type Options<Patch> = { save: (patch: Patch) => Promise<unknown>; onStatus: (status: AutosaveStatus) => void; delayMs?: number };

/**
 * Junta alterações próximas, grava uma por vez (uma resposta atrasada não
 * sobrescreve a mais nova) e guarda o que falhou para a próxima tentativa.
 */
export function createAutosaver<Patch extends object>({ save, onStatus, delayMs = 700 }: Options<Patch>) {
  let pending: Patch | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<boolean> | null = null;

  async function drain() {
    while (pending) {
      const patch = pending;
      pending = null;
      try {
        await save(patch);
      } catch {
        pending = { ...patch, ...(pending as Patch | null) };
        onStatus('error');
        return false;
      }
    }
    onStatus('saved');
    return true;
  }

  /** Grava já o que estiver pendente. Devolve false quando a gravação falhou. */
  function flush(): Promise<boolean> {
    if (timer) clearTimeout(timer);
    timer = null;
    if (running) return running;
    if (!pending) return Promise.resolve(true);
    running = drain().finally(() => { running = null; });
    return running;
  }

  return {
    queue(patch: Patch) {
      pending = { ...(pending as Patch | null), ...patch };
      onStatus('saving');
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
    /** Alterações ainda não enviadas, para não perdê-las ao recarregar os dados. */
    pending: () => pending,
    isDirty: () => Boolean(pending || running)
  };
}

export type Autosaver<Patch extends object> = ReturnType<typeof createAutosaver<Patch>>;
