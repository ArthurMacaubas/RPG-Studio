import { describe, expect, it, vi } from 'vitest';

const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { campaign: { findMany } } }));
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn(async () => ({ id: 'eu' })) }));

import { campaignService } from './campaignService';

describe('campaignService.list', () => {
  it('só informa os totais de arquivos e sessões ao Mestre da campanha', async () => {
    findMany.mockResolvedValue([
      { id: 'minha', ownerId: 'eu', _count: { files: 9, sessions: 2 } },
      { id: 'convidado', ownerId: 'outro', _count: { files: 40, sessions: 7 } }
    ]);
    const [own, joined] = await campaignService.list();
    expect(own).toMatchObject({ role: 'OWNER', _count: { files: 9, sessions: 2 } });
    expect(joined).toMatchObject({ role: 'PLAYER', _count: null });
  });
});
