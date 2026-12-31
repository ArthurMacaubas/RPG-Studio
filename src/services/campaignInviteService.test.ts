import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { campaignInvite: db } }));
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn(async () => ({ id: 'u1', email: 'jogador@example.com' })) }));
vi.mock('@/lib/access', () => ({ assertCampaignRole: vi.fn() }));
vi.mock('@/services/auditService', () => ({ recordAudit: vi.fn(async () => undefined) }));

import { apiErrorResponse } from '@/lib/apiErrors';
import { campaignInviteService } from './campaignInviteService';

const invite = { id: 'i1', status: 'PENDING', expiresAt: new Date(Date.now() + 60_000), inviteeEmail: 'jogador@example.com', campaign: { ownerId: 'mestre' } };

async function responseOf(action: Promise<unknown>) {
  const response = apiErrorResponse(await action.then(() => null, (error: unknown) => error));
  return { status: response.status, error: ((await response.json()) as { error: string }).error };
}

describe('mensagens de erro do convite', () => {
  beforeEach(() => vi.clearAllMocks());

  it('explica que o convite expirou ou já foi usado', async () => {
    db.findUnique.mockResolvedValue({ ...invite, status: 'ACCEPTED' });
    expect(await responseOf(campaignInviteService.preview('t'))).toEqual({ status: 410, error: 'Este convite expirou ou já foi utilizado.' });
  });

  it('explica que o convite não existe', async () => {
    db.findUnique.mockResolvedValue(null);
    expect(await responseOf(campaignInviteService.preview('t'))).toEqual({ status: 404, error: 'Convite não encontrado.' });
  });

  it('explica que a conta usa outro e-mail', async () => {
    db.findFirst.mockResolvedValue({ ...invite, inviteeEmail: 'outra@example.com' });
    expect(await responseOf(campaignInviteService.accept('t'))).toEqual({ status: 403, error: 'Entre com o e-mail que recebeu o convite.' });
  });
});
