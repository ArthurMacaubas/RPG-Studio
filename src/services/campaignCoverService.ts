import { Prisma } from '@prisma/client';
import { AccessDeniedError } from '@/lib/access';
import { getCurrentUser } from '@/lib/auth';
import { decodeDataUrl } from '@/lib/attachmentUrl';
import { resolveCover } from '@/lib/cover';
import { prisma } from '@/lib/prisma';
import { getPublicViewerContext, getViewerContext } from '@/lib/publicationPolicy';

/** Campos da campanha que as telas usam. A capa fica de fora: uma imagem enviada pesa centenas de KB. */
export const campaignScalars = {
  id: true,
  name: true,
  description: true,
  system: true,
  isArchived: true,
  archivedAt: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.CampaignSelect;

export const campaignCoverService = {
  /** Endereço da capa de cada campanha, sem trazer do banco o conteúdo das imagens enviadas. */
  async addresses(campaignIds: string[]): Promise<Map<string, string | null>> {
    if (campaignIds.length === 0) return new Map();
    const rows = await prisma.$queryRaw<{ id: string; cover: string | null }[]>`
      SELECT "id",
             CASE WHEN left("coverImage", 5) = 'data:'
                  THEN '/api/campaigns/' || "id" || '/capa?v=' || left(md5("coverImage"), 10) || coalesce(substring(right("coverImage", 16) from '#cor=.*$'), '')
                  ELSE "coverImage" END AS "cover"
      FROM "Campaign"
      WHERE "id" IN (${Prisma.join(campaignIds)})`;
    return new Map(rows.map((row) => [row.id, row.cover]));
  },

  async attach<T extends { id: string }>(campaign: T): Promise<T & { coverImage: string | null }> {
    return { ...campaign, coverImage: (await this.addresses([campaign.id])).get(campaign.id) ?? null };
  },

  /** A imagem enviada, para quem participa da campanha ou para qualquer pessoa com a área do jogador aberta. */
  async read(campaignId: string) {
    const viewer = (await getCurrentUser()) ? await getViewerContext(campaignId).catch(() => null) : null;
    if (!viewer && !(await getPublicViewerContext(campaignId).catch(() => null))) throw new AccessDeniedError('Capa não encontrada.', 404);
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { coverImage: true } });
    const content = decodeDataUrl(resolveCover(campaign?.coverImage, campaignId).src);
    if (!content?.isInline) throw new AccessDeniedError('Capa não encontrada.', 404);
    return content;
  }
};
