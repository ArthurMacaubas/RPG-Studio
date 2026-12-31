import { describe, expect, it, vi } from 'vitest';

const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { campaign: { findMany }, $queryRaw: vi.fn(async () => [{ id: 'minha', cover: 'arte:farol' }]) } }));
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn(async () => ({ id: 'eu' })) }));

import { campaignService } from './campaignService';

describe('campaignService.list', () => {
  it('só informa os totais de arquivos e sessões ao Mestre da campanha', async () => {
    findMany.mockResolvedValue([
      { id: 'minha', ownerId: 'eu', _count: { files: 9, sessions: 2 } },
      { id: 'convidado', ownerId: 'outro', _count: { files: 40, sessions: 7 } }
    ]);
    const [own, joined] = await campaignService.list();
    expect(own).toMatchObject({ role: 'OWNER', coverImage: 'arte:farol', _count: { files: 9, sessions: 2 } });
    expect(joined).toMatchObject({ role: 'PLAYER', _count: null });
  });

  it('na tela inicial, não conta ao jogador qual é a próxima sessão nem quem mais joga', async () => {
    const lists = [
      { id: 'minha', ownerId: 'eu', isArchived: false },
      { id: 'convidado', ownerId: 'outro', isArchived: false }
    ];
    const session = { id: 's1', name: 'A maré baixa', date: null };
    const members = [{ user: { name: 'Lia' } }];
    findMany.mockResolvedValue(lists.map((item) => ({ ...item, owner: { name: 'Mestre' }, members, sessions: [session], _count: { files: 0, sessions: 1 } })));
    const [own, joined] = await campaignService.home();
    expect(own).toMatchObject({ session: { name: 'A maré baixa' }, players: ['Lia'] });
    expect(joined).toMatchObject({ session: null, players: [], master: 'Mestre' });
  });
});
