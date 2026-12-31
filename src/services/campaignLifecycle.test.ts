import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  assertCampaignRole: vi.fn(),
  getCampaignAccess: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  findMember: vi.fn(),
  deleteMember: vi.fn()
}));

vi.mock('@/lib/access', () => ({ assertCampaignRole: mocks.assertCampaignRole, getCampaignAccess: mocks.getCampaignAccess }));
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn() }));
vi.mock('@/services/auditService', () => ({ recordAudit: vi.fn(() => Promise.resolve()) }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    campaign: { update: mocks.update, delete: mocks.remove },
    relationship: { deleteMany: vi.fn() },
    campaignFileGrant: { deleteMany: vi.fn() },
    campaignInvite: { updateMany: vi.fn() },
    campaignMember: { findUnique: mocks.findMember, delete: mocks.deleteMember },
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(() => Promise.resolve([]))
  }
}));

import { campaignMemberService } from './campaignMemberService';
import { campaignService } from './campaignService';

beforeEach(() => vi.clearAllMocks());

describe('ciclo de vida da campanha', () => {
  it('restaura uma campanha arquivada, mas não edita enquanto está arquivada', async () => {
    mocks.assertCampaignRole.mockResolvedValue({ campaign: { isArchived: true } });
    await expect(campaignService.update('c1', { name: 'Outro nome' })).rejects.toMatchObject({ status: 409 });
    expect(mocks.update).not.toHaveBeenCalled();
    mocks.update.mockResolvedValue({ id: 'c1' });
    await campaignService.update('c1', { isArchived: false });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'c1' }, data: { isArchived: false, archivedAt: null } }));
  });

  it('só o Mestre exclui', async () => {
    mocks.assertCampaignRole.mockRejectedValue(Object.assign(new Error(), { status: 403 }));
    await expect(campaignService.remove('c1')).rejects.toMatchObject({ status: 403 });
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

describe('saída de jogador', () => {
  it('o jogador sai sozinho, mas não remove outro', async () => {
    mocks.getCampaignAccess.mockResolvedValue({ role: 'PLAYER', user: { id: 'p1' } });
    mocks.findMember.mockResolvedValue({ id: 'm1', userId: 'p1', user: { name: 'P', email: 'p@x' } });
    await expect(campaignMemberService.remove('c1', 'p2')).rejects.toMatchObject({ status: 403 });
    expect(mocks.deleteMember).not.toHaveBeenCalled();
    await expect(campaignMemberService.remove('c1', 'me')).resolves.toEqual({ success: true });
    expect(mocks.deleteMember).toHaveBeenCalledWith({ where: { id: 'm1' } });
  });

  it('o Mestre não sai da própria campanha', async () => {
    mocks.getCampaignAccess.mockResolvedValue({ role: 'OWNER', user: { id: 'g1' } });
    await expect(campaignMemberService.remove('c1', 'me')).rejects.toMatchObject({ status: 422 });
  });
});
