import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn(), sessionCreate: vi.fn(), sessionDelete: vi.fn(), sessionFind: vi.fn(), cookie: { get: vi.fn(), set: vi.fn(), delete: vi.fn() } }));
vi.mock('next/headers', () => ({ cookies: () => mocks.cookie }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: mocks.user }, authSession: { create: mocks.sessionCreate, deleteMany: mocks.sessionDelete, findUnique: mocks.sessionFind } } }));
vi.mock('@/services/auditService', () => ({ recordAudit: () => Promise.resolve() }));

import { getCurrentUser, hashPassword, loginUser } from './auth';

describe('auth', () => {
  beforeEach(() => vi.clearAllMocks());

  it('nunca devolve o hash da senha no login', async () => {
    mocks.user.mockResolvedValue({ id: 'u1', name: 'Ana', email: 'ana@example.com', createdAt: new Date(), passwordHash: await hashPassword('segredo-1') });
    const user = await loginUser('ana@example.com', 'segredo-1');
    expect(Object.keys(user).sort()).toEqual(['createdAt', 'email', 'id', 'name']);
  });

  it('recusa e-mail desconhecido com o mesmo erro de senha errada', async () => {
    mocks.user.mockResolvedValue(null);
    await expect(loginUser('ninguem@example.com', 'qualquer')).rejects.toMatchObject({ status: 401, message: 'E-mail ou senha inválidos.' });
    expect(mocks.sessionCreate).not.toHaveBeenCalled();
  });

  it('trata sessão vencida como visitante sem mexer no cookie durante a página', async () => {
    mocks.cookie.get.mockReturnValue({ value: 'token' });
    mocks.sessionFind.mockResolvedValue({ id: 's1', expiresAt: new Date(0), lastSeenAt: new Date(), user: { id: 'u1' } });
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(mocks.sessionDelete).toHaveBeenCalled();
    expect(mocks.cookie.delete).not.toHaveBeenCalled();
  });
});
