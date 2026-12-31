import { prisma } from '@/lib/prisma';
import { computeCampaignHealth } from '@/services/campaignHealthService';
import { getCampaignAccess } from '@/lib/access';
import { DomainError } from '@/lib/apiErrors';

export const campaignDashboardService = {
  async get(campaignId: string) {
    const access = await getCampaignAccess(campaignId);
    if (access.role !== 'OWNER') throw new DomainError('Dashboard administrativo indisponível para jogador.', 404);
    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    if (!campaign) return null;
    const [fileCount, recentFiles, byType, nextSession, health] = await Promise.all([
      prisma.campaignFile.count({ where: { campaignId, isTrashed: false, isArchived: false } }),
      prisma.campaignFile.findMany({ where: { campaignId, isTrashed: false }, orderBy: { updatedAt: 'desc' }, take: 6 }),
      prisma.campaignFile.groupBy({ by: ['type'], where: { campaignId, isTrashed: false, isArchived: false }, _count: { _all: true } }),
      // Mesma ordem usada pela Sala para escolher o planejamento inicial.
      prisma.session.findFirst({ where: { campaignId, status: 'PLANNED' }, orderBy: [{ order: 'asc' }, { id: 'asc' }], select: { id: true, name: true, date: true } }),
      computeCampaignHealth(campaignId)
    ]);

    return { campaign, fileCount, recentFiles, byType, nextSession, health };
  }
};
