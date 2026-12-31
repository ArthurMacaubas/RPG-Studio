import { assertCampaignRole } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import type { CampaignCounts, CampaignPlayer } from '@/types';

export const campaignShellService = {
  /** Jogadores na ordem em que entraram. Quem tem lugar marcado (P1 a P4) fica com ele. */
  async players(campaignId: string): Promise<CampaignPlayer[]> {
    const members = await prisma.campaignMember.findMany({ where: { campaignId, role: 'PLAYER' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { audience: true, user: { select: { id: true, name: true } } } });
    const taken = new Set<string>(members.flatMap((member) => member.audience ?? []));
    const free = members.map((_, index) => `P${index + 1}`).filter((tag) => !taken.has(tag));
    return members.map(({ audience, user }) => ({ id: user.id, name: user.name, tag: audience ?? free.shift()! })).sort((a, b) => a.tag.localeCompare(b.tag, 'pt-BR', { numeric: true }));
  },

  /** Totais do menu e da barra de status. Só o Mestre: eles revelam conteúdo ainda não publicado. */
  async counts(campaignId: string): Promise<CampaignCounts> {
    await assertCampaignRole(campaignId, 'OWNER');
    const [byType, [totals], players] = await Promise.all([
      prisma.campaignFile.groupBy({ by: ['type'], where: { campaignId, isTrashed: false, isArchived: false }, _count: { _all: true } }),
      prisma.$queryRaw<Omit<CampaignCounts, 'byType' | 'files' | 'players'>[]>`
        SELECT (SELECT count(*)::int FROM "CampaignFile" WHERE "campaignId" = ${campaignId} AND "isTrashed") AS "trashed",
               (SELECT count(*)::int FROM "Relationship" WHERE "campaignId" = ${campaignId}) AS "links",
               (SELECT count(*)::int FROM "BoardNode" WHERE "campaignId" = ${campaignId}) AS "board",
               (SELECT count(*)::int FROM "Session" WHERE "campaignId" = ${campaignId}) AS "sessions",
               (SELECT count(*)::int FROM "TimelineEvent" WHERE "campaignId" = ${campaignId}) AS "events"`,
      this.players(campaignId)
    ]);
    return {
      ...totals!,
      players,
      byType: Object.fromEntries(byType.map((item) => [item.type, item._count._all])),
      files: byType.reduce((sum, item) => sum + item._count._all, 0)
    };
  }
};
