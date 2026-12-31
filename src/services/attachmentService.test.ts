import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ find: vi.fn(), file: vi.fn(), user: vi.fn(), viewer: vi.fn(), publicViewer: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { attachment: { findUnique: mocks.find }, campaignFile: { findFirst: mocks.file } } }));
vi.mock('@/lib/auth', () => ({ getCurrentUser: mocks.user, requireUser: vi.fn() }));
vi.mock('@/lib/publicationPolicy', () => ({ getViewerContext: mocks.viewer, getPublicViewerContext: mocks.publicViewer, publishedFileWhere: () => ({ published: true }) }));

import { attachmentService } from './attachmentService';

describe('attachmentService.read', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.find.mockResolvedValue({ url: 'data:image/png;base64,aGk=', label: 'Mapa', file: { id: 'f1', campaignId: 'c1', authorId: null } });
    mocks.user.mockResolvedValue({ id: 'u1' });
    mocks.viewer.mockResolvedValue({ kind: 'PLAYER', userId: 'u1' });
    mocks.publicViewer.mockResolvedValue({ kind: 'PUBLIC' });
    mocks.file.mockResolvedValue(null);
  });

  it('entrega ao Mestre', async () => {
    mocks.viewer.mockResolvedValue({ kind: 'OWNER', userId: 'u1' });
    await expect(attachmentService.read('a1')).resolves.toMatchObject({ type: 'image/png', label: 'Mapa' });
  });

  it('nega ao jogador e ao visitante quando o arquivo não foi publicado', async () => {
    await expect(attachmentService.read('a1')).rejects.toMatchObject({ status: 404 });
    mocks.user.mockResolvedValue(null);
    await expect(attachmentService.read('a1')).rejects.toMatchObject({ status: 404 });
  });

  it('nega ao visitante quando a área pública está pausada', async () => {
    mocks.user.mockResolvedValue(null);
    mocks.publicViewer.mockRejectedValue(new Error('pausada'));
    mocks.file.mockResolvedValue({ id: 'f1' });
    await expect(attachmentService.read('a1')).rejects.toMatchObject({ status: 404 });
  });

  it('entrega ao visitante quando o arquivo está publicado para todos', async () => {
    mocks.user.mockResolvedValue(null);
    mocks.file.mockResolvedValue({ id: 'f1' });
    await expect(attachmentService.read('a1')).resolves.toMatchObject({ isInline: true });
  });

  it('confere o acesso mesmo quando o navegador já tem a cópia', async () => {
    await expect(attachmentService.read('a1', true)).rejects.toMatchObject({ status: 404 });
    mocks.viewer.mockResolvedValue({ kind: 'OWNER', userId: 'u1' });
    await expect(attachmentService.read('a1', true)).resolves.toBeNull();
  });
});
