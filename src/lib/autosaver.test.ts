import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutosaver } from './autosaver';

type Patch = { name?: string; content?: string };

describe('createAutosaver', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('junta alterações próximas em uma gravação', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const saver = createAutosaver<Patch>({ save, onStatus: vi.fn(), delayMs: 100 });
    saver.queue({ name: 'A' });
    saver.queue({ name: 'AB', content: 'x' });
    await vi.advanceTimersByTimeAsync(100);
    expect(save.mock.calls).toEqual([[{ name: 'AB', content: 'x' }]]);
  });

  it('flush grava na hora, sem esperar o intervalo', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const saver = createAutosaver<Patch>({ save, onStatus: vi.fn() });
    saver.queue({ name: 'A' });
    await expect(saver.flush()).resolves.toBe(true);
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('não envia duas gravações ao mesmo tempo e termina com a mais nova', async () => {
    let release = () => {};
    const save = vi.fn().mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; })).mockResolvedValue(undefined);
    const saver = createAutosaver<Patch>({ save, onStatus: vi.fn() });
    saver.queue({ name: 'velho' });
    const done = saver.flush();
    saver.queue({ name: 'novo' });
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledTimes(1);
    release();
    await done;
    expect(save.mock.calls.map(([patch]) => patch.name)).toEqual(['velho', 'novo']);
  });

  it('guarda o que falhou e envia junto na próxima tentativa', async () => {
    const onStatus = vi.fn();
    const save = vi.fn().mockRejectedValueOnce(new Error('rede')).mockResolvedValue(undefined);
    const saver = createAutosaver<Patch>({ save, onStatus });
    saver.queue({ name: 'A' });
    await expect(saver.flush()).resolves.toBe(false);
    expect(onStatus).toHaveBeenLastCalledWith('error');
    expect(saver.isDirty()).toBe(true);
    saver.queue({ content: 'x' });
    await saver.flush();
    expect(save).toHaveBeenLastCalledWith({ name: 'A', content: 'x' });
    expect(onStatus).toHaveBeenLastCalledWith('saved');
  });
});
