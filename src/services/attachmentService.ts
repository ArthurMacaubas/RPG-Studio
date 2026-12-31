import { Prisma } from '@prisma/client';
import { getCurrentUser } from '@/lib/auth';
import { AccessDeniedError } from '@/lib/access';
import { decodeDataUrl, presentAttachment } from '@/lib/attachmentUrl';
import { prisma } from '@/lib/prisma';
import { getPublicViewerContext, getViewerContext, publishedFileWhere } from '@/lib/publicationPolicy';

type AttachmentRow = { id: string; fileId: string; url: string; label: string | null; mimeType: string | null; createdAt: Date };

/**
 * Acrescenta os anexos aos arquivos sem trazer do banco o conteúdo das imagens
 * enviadas: só o começo do valor, suficiente para reconhecer o tipo.
 */
export async function withAttachments<T extends { id: string }>(files: T[]): Promise<Array<T & { attachments: AttachmentRow[] }>> {
  if (files.length === 0) return [];
  const rows = await prisma.$queryRaw<AttachmentRow[]>`
    SELECT "id", "fileId", "label", "mimeType", "createdAt",
           CASE WHEN "url" ILIKE 'data:%' THEN left("url", 100) ELSE "url" END AS "url"
    FROM "Attachment"
    WHERE "fileId" IN (${Prisma.join(files.map((file) => file.id))})
    ORDER BY "createdAt" ASC`;
  const byFile = new Map<string, AttachmentRow[]>();
  for (const row of rows) byFile.set(row.fileId, [...(byFile.get(row.fileId) ?? []), presentAttachment(row)]);
  return files.map((file) => ({ ...file, attachments: byFile.get(file.id) ?? [] }));
}

async function canReadFile(file: { id: string; campaignId: string; authorId: string | null }) {
  const user = await getCurrentUser();
  // O jogador sempre vê a própria ficha, mesmo com a área do jogador pausada.
  const viewer = user ? await getViewerContext(file.campaignId).catch(() => null) : null;
  if (viewer?.kind === 'OWNER' || (viewer?.kind === 'PLAYER' && file.authorId === viewer.userId)) return true;
  const publishedViewer = viewer
    ? await getViewerContext(file.campaignId, { requirePlayerMode: true }).catch(() => null)
    : await getPublicViewerContext(file.campaignId).catch(() => null);
  if (!publishedViewer) return false;
  return Boolean(await prisma.campaignFile.findFirst({ where: { id: file.id, ...publishedFileWhere(publishedViewer) }, select: { id: true } }));
}

export const attachmentService = {
  /** Confere o acesso sempre; o conteúdo só é lido quando o navegador ainda não o tem. */
  async read(id: string, alreadyCached = false) {
    const attachment = await prisma.attachment.findUnique({
      where: { id },
      select: { label: true, file: { select: { id: true, campaignId: true, authorId: true } } }
    });
    if (!attachment || !(await canReadFile(attachment.file))) throw new AccessDeniedError('Anexo não encontrado.', 404);
    if (alreadyCached) return null;
    const stored = await prisma.attachment.findUnique({ where: { id }, select: { url: true } });
    const content = stored ? decodeDataUrl(stored.url) : null;
    if (!content) throw new AccessDeniedError('Anexo não encontrado.', 404);
    return { ...content, label: attachment.label };
  }
};
