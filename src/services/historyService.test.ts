import { beforeEach, describe, expect, it, vi } from 'vitest';

const entry = vi.hoisted(() => ({ findFirst: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { fileHistoryEntry: entry } }));

import { logEdit } from './historyService';

const recent = { id: 'h1', action: 'edited', summary: null, authorId: 'u1' };

describe('logEdit', () => {
  beforeEach(() => vi.clearAllMocks());

  it('junta edições seguidas da mesma pessoa em um registro', async () => {
    entry.findFirst.mockResolvedValue({ ...recent, createdAt: new Date(Date.now() - 60_000) });
    await expect(logEdit('f1', undefined, 'u1')).resolves.toBe(false);
    expect(entry.create).not.toHaveBeenCalled();
    expect(entry.update).toHaveBeenCalledWith({ where: { id: 'h1' }, data: { createdAt: expect.any(Date) } });
  });

  it.each([
    ['passou da janela', { createdAt: new Date(Date.now() - 11 * 60_000) }],
    ['outra pessoa', { createdAt: new Date(), authorId: 'u2' }],
    ['outra ação', { createdAt: new Date(), action: 'archived' }]
  ])('cria um registro novo quando %s', async (_label, change) => {
    entry.findFirst.mockResolvedValue({ ...recent, ...change });
    await expect(logEdit('f1', undefined, 'u1')).resolves.toBe(true);
    expect(entry.create).toHaveBeenCalledTimes(1);
  });
});
