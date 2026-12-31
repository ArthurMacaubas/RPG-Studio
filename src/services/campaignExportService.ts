import type {
  CampaignExportDocument,
  CampaignExportBoardView
} from '@/types';
import { assertCampaignRole } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { asArray, isRecord } from './campaignTransferValidation';

type ExportSource = Awaited<ReturnType<typeof loadExportSource>>;

async function loadExportSource(campaignId: string, ownerId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, ownerId },
    include: {
      attributes: { orderBy: { order: 'asc' } },
      skills: { orderBy: { order: 'asc' } },
      classes: { orderBy: { name: 'asc' } },
      races: { orderBy: { name: 'asc' } },
      files: {
        orderBy: { createdAt: 'asc' },
        include: {
          tags: { include: { tag: true } },
          attachments: { orderBy: { createdAt: 'asc' } },
          comments: { orderBy: { createdAt: 'asc' } },
          history: { orderBy: { createdAt: 'asc' } },
          playerVisibility: true
        }
      },
      tags: { orderBy: { name: 'asc' } },
      favoriteFolders: {
        orderBy: { order: 'asc' },
        include: { entries: { orderBy: { order: 'asc' } } }
      },
      sessions: {
        orderBy: { order: 'asc' },
        include: {
          files: true,
          hypothesisLinks: { orderBy: { hypothesis: { title: 'asc' } }, include: { hypothesis: { select: { id: true } } } },
          boardViewLinks: { orderBy: { view: { order: 'asc' } }, include: { view: { select: { id: true } } } }
        }
      },
      timelineEvents: { orderBy: [{ happenedAt: 'asc' }, { order: 'asc' }] },
      boardNodes: true,
      boardEdges: { include: { fromNode: true, toNode: true } },
      investigationBoardPins: { orderBy: { createdAt: 'asc' } },
      investigationBoardGroups: { orderBy: { createdAt: 'asc' }, include: { items: { orderBy: { createdAt: 'asc' }, include: { boardNode: { select: { fileId: true } } } } } },
      investigationBoardViews: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] },
      playerModeConfig: true,
      briefing: true,
      hypotheses: {
        orderBy: { createdAt: 'asc' },
        include: {
          evidence: {
            orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
            include: { file: { select: { id: true } } }
          }
        }
      }
    }
  });
  if (!campaign) return null;
  const [relationships, relationshipTypes] = await Promise.all([
    prisma.relationship.findMany({ where: { campaignId }, include: { type: true }, orderBy: { createdAt: 'asc' } }),
    prisma.relationshipType.findMany({ where: { OR: [{ campaignId: null }, { campaignId }] }, orderBy: [{ campaignId: 'asc' }, { name: 'asc' }] })
  ]);
  return { campaign, relationships, relationshipTypes };
}

async function getExportSource(campaignId: string) {
  const access = await assertCampaignRole(campaignId, 'OWNER');
  return loadExportSource(campaignId, access.user.id);
}

function buildExportDocument(source: NonNullable<ExportSource>): CampaignExportDocument {
  const { campaign, relationships, relationshipTypes } = source;
  const files = campaign.files.map((file) => ({
    id: file.id,
    type: file.type,
    name: file.name,
    description: file.description,
    content: file.content,
    authorId: file.authorId,
    data: (file.data ?? {}) as Record<string, unknown>,
    isFavorite: file.isFavorite,
    isArchived: file.isArchived,
    isTrashed: file.isTrashed,
    trashedAt: file.trashedAt?.toISOString() ?? null,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
    tags: file.tags.map(({ tag }) => tag.id),
    attachments: file.attachments.map((attachment) => ({
      url: attachment.url,
      label: attachment.label,
      mimeType: attachment.mimeType,
      createdAt: attachment.createdAt.toISOString()
    })),
    comments: file.comments.map((comment) => ({
      authorId: comment.authorId,
      body: comment.body,
      createdAt: comment.createdAt.toISOString()
    })),
    history: file.history.map((entry) => ({
      action: entry.action,
      summary: entry.summary,
      authorId: entry.authorId,
      createdAt: entry.createdAt.toISOString()
    }))
  }));
  const nodeIdToFileId = new Map(campaign.boardNodes.map((node) => [node.id, node.fileId]));
  const pinIndexById = new Map(campaign.investigationBoardPins.map((pin, index) => [pin.id, index]));
  const groupIndexById = new Map(campaign.investigationBoardGroups.map((group, index) => [group.id, index]));
  const exportViewSnapshot = (snapshot: unknown): CampaignExportBoardView['snapshot'] => {
    const source = isRecord(snapshot) ? snapshot : {};
    const { pinIds: sourcePinIds, groupIds: sourceGroupIds, ...navigation } = source;
    const pinIndexes = asArray(sourcePinIds).filter((id): id is string => typeof id === 'string' && pinIndexById.has(id)).map((id) => pinIndexById.get(id)!);
    const groupIndexes = asArray(sourceGroupIds).filter((id): id is string => typeof id === 'string' && groupIndexById.has(id)).map((id) => groupIndexById.get(id)!);
    return { ...navigation, pinIndexes, groupIndexes } as CampaignExportBoardView['snapshot'];
  };

  return {
    format: 'rpg-campaign-studio',
    version: 1,
    exportedAt: new Date().toISOString(),
    campaign: {
      id: campaign.id,
      name: campaign.name,
      description: campaign.description,
      system: campaign.system,
      coverImage: campaign.coverImage
    },
    customSystem: {
      attributes: campaign.attributes.map((item) => ({ ...item, id: item.id })),
      skills: campaign.skills.map((item) => ({ ...item, id: item.id })),
      classes: campaign.classes.map((item) => ({ ...item, id: item.id })),
      races: campaign.races.map((item) => ({ ...item, id: item.id }))
    },
    files,
    tags: campaign.tags.map((tag) => ({
      id: tag.id,
      name: tag.name,
      color: tag.color,
      icon: tag.icon,
      description: tag.description
    })),
    relationships: relationships.map((relationship) => ({
      id: relationship.id,
      fromId: relationship.fromId,
      toId: relationship.toId,
      kind: relationship.kind,
      typeKey: relationship.type.key,
      label: relationship.label,
      description: relationship.description,
      importance: relationship.importance,
      visibility: relationship.visibility,
      createdAt: relationship.createdAt.toISOString(),
      updatedAt: relationship.updatedAt.toISOString()
    })),
    relationshipTypes: relationshipTypes.map((relationshipType) => ({ id: relationshipType.id, scope: relationshipType.campaignId ? 'CAMPAIGN' as const : 'GLOBAL' as const, key: relationshipType.key, name: relationshipType.name, description: relationshipType.description, directional: relationshipType.directional, color: relationshipType.color, icon: relationshipType.icon })),
    favoriteFolders: campaign.favoriteFolders.map((folder) => ({
      name: folder.name,
      icon: folder.icon,
      color: folder.color,
      order: folder.order,
      isCollapsed: folder.isCollapsed,
      entries: folder.entries.map((entry) => ({ fileId: entry.fileId, order: entry.order }))
    })),
    briefing: campaign.briefing ? {
      title: campaign.briefing.title,
      body: campaign.briefing.body,
      isPublished: campaign.briefing.isPublished,
      createdAt: campaign.briefing.createdAt.toISOString(),
      updatedAt: campaign.briefing.updatedAt.toISOString()
    } : null,
    sessions: campaign.sessions.map((session) => ({
      id: session.id,
      name: session.name,
      date: session.date?.toISOString() ?? null,
      summary: session.summary,
      checklist: session.checklist,
      objectives: session.objectives ?? [],
      agenda: session.agenda ?? [],
      postSummary: session.postSummary ?? null,
      status: session.status ?? 'PLANNED',
      completedAt: session.completedAt?.toISOString() ?? null,
      order: session.order,
      fileIds: session.files.map((link) => link.fileId),
      hypothesisIds: (session.hypothesisLinks ?? []).map((link) => link.hypothesis.id),
      viewIds: (session.boardViewLinks ?? []).map((link) => link.view.id)
    })),
    timelineEvents: campaign.timelineEvents.map((event) => ({
      title: event.title,
      happenedAt: event.happenedAt.toISOString(),
      order: event.order,
      fileId: event.fileId,
      isPublished: event.isPublished
    })),
    board: {
      nodes: campaign.boardNodes.map((node) => ({ fileId: node.fileId, x: node.x, y: node.y })),
      edges: campaign.boardEdges.map((edge) => ({
        fromFileId: nodeIdToFileId.get(edge.fromNodeId) ?? '',
        toFileId: nodeIdToFileId.get(edge.toNodeId) ?? '',
        label: edge.label,
        color: edge.color,
        description: edge.description,
        curve: edge.curve
      })),
      pins: campaign.investigationBoardPins.map((pin) => ({ text: pin.text, x: pin.x, y: pin.y, color: pin.color })),
      groups: campaign.investigationBoardGroups.map((group) => ({ name: group.name, color: group.color, x: group.x, y: group.y, width: group.width, height: group.height, fileIds: group.items.map((item) => item.boardNode.fileId) })),
      views: (campaign.investigationBoardViews ?? []).map((view) => ({ id: view.id, name: view.name, kind: view.kind, description: view.description, order: view.order, snapshot: exportViewSnapshot(view.snapshot) }))
    },
    playerMode: {
      isEnabled: campaign.playerModeConfig?.isEnabled ?? false,
      visibility: campaign.files
        .filter((file) => file.playerVisibility)
        .map((file) => ({ fileId: file.id, isVisible: file.playerVisibility?.isVisible ?? false }))
    },
    investigation: {
      hypotheses: campaign.hypotheses.map((hypothesis) => ({
        id: hypothesis.id,
        title: hypothesis.title,
        summary: hypothesis.summary,
        status: hypothesis.status,
        createdAt: hypothesis.createdAt.toISOString(),
        updatedAt: hypothesis.updatedAt.toISOString(),
        evidence: hypothesis.evidence.map((evidence) => ({
          id: evidence.id,
          fileId: evidence.file.id,
          stance: evidence.stance,
          note: evidence.note,
          order: evidence.order,
          createdAt: evidence.createdAt.toISOString(),
          updatedAt: evidence.updatedAt.toISOString()
        }))
      }))
    }
  };
}

export async function exportCampaign(campaignId: string): Promise<CampaignExportDocument> {
  const source = await getExportSource(campaignId);
  if (!source) throw new Error('Campanha não encontrada.');
  return buildExportDocument(source);
}

export async function exportCampaignAsOwner(campaignId: string, ownerId: string): Promise<CampaignExportDocument> {
  const source = await loadExportSource(campaignId, ownerId);
  if (!source) throw new Error('Campanha não encontrada.');
  return buildExportDocument(source);
}
