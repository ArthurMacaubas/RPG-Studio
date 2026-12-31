import { prisma } from '@/lib/prisma';
import { assertCampaignRole, getCampaignAccess } from '@/lib/access';
import { PublicApiError } from '@/lib/apiErrors';
import { requireUser } from '@/lib/auth';
import { fileRefSelect } from '@/lib/fileSelects';
import type { SystemType } from '@/types';

export interface CreateCampaignInput {
  name: string;
  description?: string;
  system: SystemType;
}

export interface UpdateCampaignInput {
  name?: string;
  description?: string | null;
  coverImage?: string;
  isArchived?: boolean;
}

// All campaign persistence goes through this service — API routes and
// server components should never call `prisma` directly for campaigns.
// Keeping the boundary here is what lets us swap storage or add
// authorization checks in one place later.
export const campaignService = {
  async list(opts: { includeArchived?: boolean } = {}) {
    const user = await requireUser();
    const campaigns = await prisma.campaign.findMany({
      where: {
        OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
        isArchived: opts.includeArchived ? undefined : false
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { files: true, sessions: true } }
      }
    });
    // O total de arquivos revelaria ao jogador quanto conteúdo ainda não foi publicado.
    return campaigns.map((campaign) => campaign.ownerId === user.id
      ? { ...campaign, role: 'OWNER' as const }
      : { ...campaign, role: 'PLAYER' as const, _count: null });
  },

  async get(id: string) {
    const access = await getCampaignAccess(id);
    if (access.role === 'PLAYER') {
      return prisma.campaign.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          description: true,
          system: true,
          coverImage: true,
          isArchived: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
          attributes: { orderBy: { order: 'asc' } },
          skills: { orderBy: { order: 'asc' } },
          classes: true,
          races: true,
          favoriteFolders: {
            where: { id: { in: [] } },
            orderBy: { order: 'asc' },
            include: { entries: { where: { file: { isTrashed: false } }, include: { file: { select: fileRefSelect } }, orderBy: { order: 'asc' } } }
          }
        }
      });
    }
    return prisma.campaign.findUnique({
      where: { id },
      include: {
        _count: { select: { files: true, sessions: true } },
        attributes: { orderBy: { order: 'asc' } },
        skills: { orderBy: { order: 'asc' } },
        classes: true,
        races: true,
        favoriteFolders: {
          orderBy: { order: 'asc' },
          include: { entries: { where: { file: { isTrashed: false } }, include: { file: { select: fileRefSelect } }, orderBy: { order: 'asc' } } }
        }
      }
    });
  },

  async create(input: CreateCampaignInput) {
    const user = await requireUser();
    return prisma.campaign.create({
      data: {
        name: input.name,
        description: input.description,
        system: input.system,
        ownerId: user.id,
        favoriteFolders: {
          create: [{ name: 'Sessão Atual', order: 0 }]
        },
        playerModeConfig: {
          create: { isEnabled: false }
        }
      }
    });
  },

  async update(id: string, input: UpdateCampaignInput) {
    const { campaign } = await assertCampaignRole(id, 'OWNER');
    // Arquivada, a campanha só aceita ser restaurada.
    if (campaign.isArchived && input.isArchived !== false) throw new PublicApiError(409, 'CONFLICT', 'A campanha está arquivada. Restaure-a para editar.');
    const { isArchived, ...fields } = input;
    return prisma.campaign.update({
      where: { id },
      data: { ...fields, ...(isArchived === undefined ? {} : { isArchived, archivedAt: isArchived ? new Date() : null }) }
    });
  },

  async remove(id: string) {
    await assertCampaignRole(id, 'OWNER');
    // O tipo de relação não pode sair enquanto houver relações que o usam.
    await prisma.$transaction([
      prisma.relationship.deleteMany({ where: { campaignId: id } }),
      prisma.campaign.delete({ where: { id } })
    ]);
  }
};
