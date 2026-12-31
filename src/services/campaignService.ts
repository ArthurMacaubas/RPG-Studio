import { prisma } from '@/lib/prisma';
import { assertCampaignRole, getCampaignAccess } from '@/lib/access';
import { PublicApiError } from '@/lib/apiErrors';
import { requireUser } from '@/lib/auth';
import { fileRefSelect } from '@/lib/fileSelects';
import { campaignCoverService, campaignScalars } from '@/services/campaignCoverService';
import type { SystemType } from '@/types';

export interface CreateCampaignInput {
  name: string;
  description?: string;
  system: SystemType;
  coverImage?: string;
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
      select: { ...campaignScalars, _count: { select: { files: true, sessions: true } } }
    });
    const covers = await campaignCoverService.addresses(campaigns.map((campaign) => campaign.id));
    // O total de arquivos revelaria ao jogador quanto conteúdo ainda não foi publicado.
    return campaigns.map((campaign) => ({
      ...campaign,
      coverImage: covers.get(campaign.id) ?? null,
      ...(campaign.ownerId === user.id ? { role: 'OWNER' as const } : { role: 'PLAYER' as const, _count: null })
    }));
  },

  /** A lista com o que a tela inicial mostra: próxima sessão e jogadores para o Mestre, quem mestra para o jogador. */
  async home() {
    const user = await requireUser();
    const [campaigns, details] = await Promise.all([
      this.list({ includeArchived: true }),
      prisma.campaign.findMany({
        where: { isArchived: false, OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
        select: {
          id: true,
          ownerId: true,
          owner: { select: { name: true } },
          members: { select: { user: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
          sessions: { where: { status: 'PLANNED' }, orderBy: [{ order: 'asc' }, { id: 'asc' }], take: 1, select: { id: true, name: true, date: true } }
        }
      })
    ]);
    const byId = new Map(details.map((detail) => [detail.id, detail]));
    return campaigns.map(({ id, name, description, system, coverImage, isArchived, role }) => {
      const detail = byId.get(id);
      const isOwner = role === 'OWNER';
      const session = isOwner ? detail?.sessions[0] : undefined;
      return {
        id, name, description, system, coverImage, isArchived, role,
        master: detail?.owner.name ?? null,
        players: isOwner ? detail?.members.map((member) => member.user.name) ?? [] : [],
        // A preparação da sessão é só do Mestre.
        session: session ? { id: session.id, name: session.name, date: session.date?.toISOString() ?? null } : null
      };
    });
  },

  async get(id: string) {
    const access = await getCampaignAccess(id);
    if (access.role === 'PLAYER') {
      const joined = await prisma.campaign.findUnique({
        where: { id },
        select: {
          ...campaignScalars,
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
      return joined && campaignCoverService.attach(joined);
    }
    const own = await prisma.campaign.findUnique({
      where: { id },
      select: {
        ...campaignScalars,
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
    return own && campaignCoverService.attach(own);
  },

  async create(input: CreateCampaignInput) {
    const user = await requireUser();
    return prisma.campaign.create({
      data: {
        name: input.name,
        description: input.description,
        system: input.system,
        coverImage: input.coverImage,
        ownerId: user.id,
        favoriteFolders: {
          create: [{ name: 'Sessão Atual', order: 0 }]
        },
        playerModeConfig: {
          create: { isEnabled: false }
        }
      },
      select: campaignScalars
    });
  },

  async update(id: string, input: UpdateCampaignInput) {
    const { campaign } = await assertCampaignRole(id, 'OWNER');
    // Arquivada, a campanha só aceita ser restaurada.
    if (campaign.isArchived && input.isArchived !== false) throw new PublicApiError(409, 'CONFLICT', 'A campanha está arquivada. Restaure-a para editar.');
    const { isArchived, ...fields } = input;
    const updated = await prisma.campaign.update({
      where: { id },
      select: campaignScalars,
      data: { ...fields, ...(isArchived === undefined ? {} : { isArchived, archivedAt: isArchived ? new Date() : null }) }
    });
    return campaignCoverService.attach(updated);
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
