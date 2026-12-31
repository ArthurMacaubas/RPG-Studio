import { isStorableCover } from '@/lib/cover';
import { randomBytes } from 'crypto';
import type { Prisma } from '@prisma/client';
import type {
  CampaignExportDocument,
  CampaignImportDryRun,
  CampaignImportIdentityMode,
  RelationshipKind
} from '@/types';
import { prisma } from '@/lib/prisma';
import {
  CampaignTransferError,
  RELATIONSHIP_KINDS,
  asArray,
  dateFromValidated,
  effectiveRelationshipTypeKey,
  isRecord,
  relationshipTypeValidationIssues,
  remapCustomSystemData,
  validateCampaignExportDocument
} from './campaignTransferValidation';

export function dryRunCampaignImport(input: unknown, options: { identityMode?: CampaignImportIdentityMode } = {}): CampaignImportDryRun {
  const identityMode = options.identityMode ?? 'REMAP';
  const validation = validateCampaignExportDocument(input);
  const document = isRecord(input) ? input : {};
  const customSystem = isRecord(document.customSystem) ? document.customSystem : {};
  return {
    canImport: validation.valid,
    identityMode,
    validation,
    identityPlan: {
      strategy: identityMode === 'REMAP' ? 'REMAP_ALL' : 'PRESERVE_WHEN_AVAILABLE',
      campaignId: identityMode === 'REMAP' ? 'REMAP' : 'PRESERVE_WHEN_AVAILABLE',
      files: asArray(document.files).length,
      tags: asArray(document.tags).length,
      relationshipTypes: asArray(document.relationshipTypes).length,
      relationships: asArray(document.relationships).length,
      hypotheses: asArray(isRecord(document.investigation) ? document.investigation.hypotheses : undefined).length,
      hypothesisEvidence: asArray(isRecord(document.investigation) ? document.investigation.hypotheses : undefined).reduce((total, hypothesis) => total + (isRecord(hypothesis) ? asArray(hypothesis.evidence).length : 0), 0),
      boardPins: asArray(isRecord(document.board) ? document.board.pins : undefined).length,
      boardGroups: asArray(isRecord(document.board) ? document.board.groups : undefined).length,
      boardViews: asArray(isRecord(document.board) ? document.board.views : undefined).length,
      sessions: asArray(document.sessions).length,
      sessionHypothesisLinks: asArray(document.sessions).reduce((total, session) => total + (isRecord(session) ? asArray(session.hypothesisIds).length : 0), 0),
      sessionBoardViewLinks: asArray(document.sessions).reduce((total, session) => total + (isRecord(session) ? asArray(session.viewIds).length : 0), 0),
      customSystemEntities: asArray(customSystem.attributes).length + asArray(customSystem.skills).length + asArray(customSystem.classes).length + asArray(customSystem.races).length
    }
  };
}

/** Mesmo formato dos ids que o Prisma gera: as rotas conferem se é um cuid. */
function newId() {
  return `c${randomBytes(12).toString('hex')}`;
}

function planIds(items: ReadonlyArray<{ id: string }>, available: (id: string) => string | undefined) {
  return new Map(items.map((item) => [item.id, available(item.id) ?? newId()]));
}

/** Grava a lista inteira em um comando. Nulo marca o que aponta para algo ausente e fica de fora. */
async function insert<Row>(table: { createMany(args: { data: Row[] }): Promise<unknown> }, rows: ReadonlyArray<Row | null>) {
  const data = rows.filter((row): row is Row => row !== null);
  if (data.length) await table.createMany({ data });
}

export async function importCampaign(ownerId: string, input: unknown, options: { identityMode?: CampaignImportIdentityMode } = {}) {
  const dryRun = dryRunCampaignImport(input, options);
  const validation = dryRun.validation;
  if (!validation.valid) throw new CampaignTransferError(validation);
  const document = input as CampaignExportDocument;
  const preserveIds = options.identityMode === 'PRESERVE_WHEN_AVAILABLE';

  const created = await prisma.$transaction(async (tx) => {
    const globalRelationshipTypes = await tx.relationshipType.findMany({ where: { campaignId: null } });
    const globalValidationIssues = relationshipTypeValidationIssues(document, new Set(globalRelationshipTypes.map((relationshipType) => relationshipType.key)));
    if (globalValidationIssues.length > 0) {
      throw new CampaignTransferError({
        valid: false,
        errors: globalValidationIssues.map((issue) => issue.message),
        issues: globalValidationIssues,
        warnings: [],
        summary: validation.summary
      });
    }

    const sourceCustomSystem = document.customSystem;
    const sourceRelationshipTypes = document.relationshipTypes ?? [];
    const sourceHypotheses = document.investigation?.hypotheses ?? [];
    const sourceSessions = document.sessions ?? [];
    const sourceBoardPins = document.board.pins ?? [];
    const sourceBoardGroups = document.board.groups ?? [];
    const sourceBoardViews = document.board.views ?? [];
    const occupied = preserveIds
      ? await Promise.all([
          tx.campaign.findUnique({ where: { id: document.campaign.id }, select: { id: true } }),
          tx.campaignAttribute.findMany({ where: { id: { in: sourceCustomSystem.attributes.map((item) => item.id) } }, select: { id: true } }),
          tx.campaignSkill.findMany({ where: { id: { in: sourceCustomSystem.skills.map((item) => item.id) } }, select: { id: true } }),
          tx.campaignClass.findMany({ where: { id: { in: sourceCustomSystem.classes.map((item) => item.id) } }, select: { id: true } }),
          tx.campaignRace.findMany({ where: { id: { in: sourceCustomSystem.races.map((item) => item.id) } }, select: { id: true } }),
          tx.tag.findMany({ where: { id: { in: document.tags.map((item) => item.id) } }, select: { id: true } }),
          tx.campaignFile.findMany({ where: { id: { in: document.files.map((item) => item.id) } }, select: { id: true } }),
          tx.session.findMany({ where: { id: { in: sourceSessions.flatMap((item) => item.id ? [item.id] : []) } }, select: { id: true } }),
          tx.investigationBoardView.findMany({ where: { id: { in: sourceBoardViews.flatMap((item) => item.id ? [item.id] : []) } }, select: { id: true } }),
          tx.relationshipType.findMany({ where: { id: { in: sourceRelationshipTypes.flatMap((item) => item.id ? [item.id] : []) } }, select: { id: true } }),
          tx.relationship.findMany({ where: { id: { in: document.relationships.flatMap((item) => item.id ? [item.id] : []) } }, select: { id: true } }),
          tx.investigationHypothesis.findMany({ where: { id: { in: sourceHypotheses.flatMap((item) => item.id ? [item.id] : []) } }, select: { id: true } }),
          tx.hypothesisEvidence.findMany({ where: { id: { in: sourceHypotheses.flatMap((item) => item.evidence.flatMap((evidence) => evidence.id ? [evidence.id] : [])) } }, select: { id: true } })
        ])
      : [null, [], [], [], [], [], [], [], [], [], [], [], []] as const;
    const [occupiedCampaign, occupiedAttributes, occupiedSkills, occupiedClasses, occupiedRaces, occupiedTags, occupiedFiles, occupiedSessions, occupiedBoardViews, occupiedRelationshipTypes, occupiedRelationships, occupiedHypotheses, occupiedHypothesisEvidence] = occupied;
    const availableId = (id: string | undefined, existing: ReadonlyArray<{ id: string }> | null) => preserveIds && id && !existing?.some((item) => item.id === id) ? id : undefined;

    const campaignId = availableId(document.campaign.id, occupiedCampaign ? [occupiedCampaign] : []) ?? newId();
    const campaign = await tx.campaign.create({
      data: {
        id: campaignId,
        name: document.campaign.name,
        description: document.campaign.description,
        system: document.campaign.system,
        coverImage: isStorableCover(document.campaign.coverImage ?? '') ? document.campaign.coverImage : null,
        ownerId
      }
    });

    // Os ids são decididos aqui, e não pelo banco: assim cada tabela é gravada de uma vez.
    // Uma gravação por item estourava o tempo da operação em campanhas grandes.
    const attributeIds = planIds(sourceCustomSystem.attributes, (id) => availableId(id, occupiedAttributes));
    const skillIds = planIds(sourceCustomSystem.skills, (id) => availableId(id, occupiedSkills));
    const classIds = planIds(sourceCustomSystem.classes, (id) => availableId(id, occupiedClasses));
    const raceIds = planIds(sourceCustomSystem.races, (id) => availableId(id, occupiedRaces));
    const tagIds = planIds(document.tags, (id) => availableId(id, occupiedTags));
    const fileIds = planIds(document.files, (id) => availableId(id, occupiedFiles));

    await insert(tx.campaignAttribute, sourceCustomSystem.attributes.map((attribute) => ({
      id: attributeIds.get(attribute.id)!,
      campaignId,
      name: attribute.name,
      shortLabel: attribute.shortLabel,
      min: attribute.min,
      max: attribute.max,
      defaultVal: attribute.defaultVal,
      order: attribute.order
    })));
    await insert(tx.campaignSkill, sourceCustomSystem.skills.map((skill) => ({
      id: skillIds.get(skill.id)!,
      campaignId,
      name: skill.name,
      linkedAttr: skill.linkedAttr ? attributeIds.get(skill.linkedAttr) ?? skill.linkedAttr : null,
      order: skill.order
    })));
    await insert(tx.campaignClass, sourceCustomSystem.classes.map((item) => ({ id: classIds.get(item.id)!, campaignId, name: item.name, description: item.description })));
    await insert(tx.campaignRace, sourceCustomSystem.races.map((item) => ({ id: raceIds.get(item.id)!, campaignId, name: item.name, description: item.description })));
    await insert(tx.tag, document.tags.map((tag) => ({ id: tagIds.get(tag.id)!, campaignId, name: tag.name, color: tag.color, icon: tag.icon, description: tag.description })));

    const relationshipTypeIds = new Map(globalRelationshipTypes.map((relationshipType) => [relationshipType.key, relationshipType.id]));
    await insert(tx.relationshipType, sourceRelationshipTypes.filter((relationshipType) => relationshipType.scope !== 'GLOBAL').map((relationshipType) => {
      const id = availableId(relationshipType.id, occupiedRelationshipTypes) ?? newId();
      const key = relationshipType.key.trim().toUpperCase();
      relationshipTypeIds.set(key, id);
      return { id, campaignId, key, name: relationshipType.name, description: relationshipType.description, directional: relationshipType.directional, color: relationshipType.color, icon: relationshipType.icon };
    }));

    await insert(tx.campaignFile, document.files.map((file, fileIndex) => ({
      id: fileIds.get(file.id)!,
      campaignId,
      type: file.type,
      name: file.name,
      description: file.description,
      content: file.content,
      // Nos sistemas prontos, atributos e perícias são fixos: não há o que renumerar.
      data: (document.campaign.system === 'CUSTOM' ? remapCustomSystemData(file.data, { attributeIds, skillIds, classIds, raceIds }) : file.data) as Prisma.InputJsonValue,
      authorId: file.authorId ?? ownerId,
      isFavorite: file.isFavorite,
      isArchived: file.isArchived,
      isTrashed: file.isTrashed,
      trashedAt: file.trashedAt ? dateFromValidated(file.trashedAt, `files[${fileIndex}].trashedAt`) : null,
      createdAt: dateFromValidated(file.createdAt, `files[${fileIndex}].createdAt`),
      updatedAt: dateFromValidated(file.updatedAt, `files[${fileIndex}].updatedAt`)
    })));
    const inFiles = <T, R>(pick: (file: CampaignExportDocument['files'][number]) => T[], build: (item: T, fileId: string, path: string, index: number) => R) =>
      document.files.flatMap((file, fileIndex) => pick(file).map((item, index) => build(item, fileIds.get(file.id)!, `files[${fileIndex}]`, index)));
    await insert(tx.fileTag, inFiles((file) => [...new Set(file.tags)], (sourceId, fileId) => {
      const tagId = tagIds.get(sourceId);
      return tagId ? { fileId, tagId } : null;
    }));
    await insert(tx.attachment, inFiles((file) => file.attachments, (attachment, fileId, path, index) => ({
      fileId,
      url: attachment.url,
      label: attachment.label,
      mimeType: attachment.mimeType,
      createdAt: dateFromValidated(attachment.createdAt, `${path}.attachments[${index}].createdAt`)
    })));
    await insert(tx.comment, inFiles((file) => file.comments, (comment, fileId, path, index) => ({
      fileId,
      authorId: comment.authorId ?? ownerId,
      body: comment.body,
      createdAt: dateFromValidated(comment.createdAt, `${path}.comments[${index}].createdAt`)
    })));
    await insert(tx.fileHistoryEntry, inFiles((file) => file.history, (entry, fileId, path, index) => ({
      fileId,
      action: entry.action,
      summary: entry.summary,
      authorId: entry.authorId ?? ownerId,
      createdAt: dateFromValidated(entry.createdAt, `${path}.history[${index}].createdAt`)
    })));

    await insert(tx.relationship, document.relationships.map((relationship, relationshipIndex) => {
      const fromId = fileIds.get(relationship.fromId);
      const toId = fileIds.get(relationship.toId);
      const typeKey = effectiveRelationshipTypeKey(relationship);
      const typeId = typeKey ? relationshipTypeIds.get(typeKey) : undefined;
      if (!typeKey || !typeId) {
        throw new CampaignTransferError({
          valid: false,
          errors: [`relationships[${relationshipIndex}].typeKey "${relationship.typeKey ?? relationship.kind}" é inválido: tipo não encontrado.`],
          warnings: [],
          summary: validation.summary
        });
      }
      if (!fromId || !toId) return null;
      return {
        id: availableId(relationship.id, occupiedRelationships) ?? newId(),
        campaignId,
        fromId,
        toId,
        typeId,
        kind: RELATIONSHIP_KINDS.includes(typeKey as RelationshipKind) ? typeKey as RelationshipKind : 'GENERIC',
        label: relationship.label,
        description: relationship.description ?? null,
        importance: relationship.importance ?? 'NORMAL',
        visibility: relationship.visibility ?? 'GM',
        createdAt: dateFromValidated(relationship.createdAt, `relationships[${relationshipIndex}].createdAt`),
        ...(relationship.updatedAt ? { updatedAt: dateFromValidated(relationship.updatedAt, `relationships[${relationshipIndex}].updatedAt`) } : {})
      };
    }));

    const folders = document.favoriteFolders.map((folder) => ({ folder, id: newId() }));
    await insert(tx.favoriteFolder, folders.map(({ folder, id }) => ({ id, campaignId, name: folder.name, icon: folder.icon, color: folder.color, order: folder.order, isCollapsed: folder.isCollapsed })));
    await insert(tx.favoriteEntry, folders.flatMap(({ folder, id }) => folder.entries.map((entry) => ({ folderId: id, entry }))).map(({ folderId, entry }) => {
      const fileId = fileIds.get(entry.fileId);
      return fileId ? { folderId, fileId, order: entry.order } : null;
    }));

    if (document.briefing && isRecord(document.briefing)) {
      await tx.campaignBriefing.create({
        data: {
          campaignId,
          title: document.briefing.title,
          body: document.briefing.body,
          isPublished: false
        }
      });
    }

    await insert(tx.timelineEvent, document.timelineEvents.map((event, eventIndex) => ({
      campaignId,
      title: event.title,
      happenedAt: dateFromValidated(event.happenedAt, `timelineEvents[${eventIndex}].happenedAt`),
      order: event.order,
      fileId: event.fileId ? fileIds.get(event.fileId) ?? null : null,
      isPublished: false
    })));

    const nodeIds = new Map(document.board.nodes.filter((node) => fileIds.has(node.fileId)).map((node) => [node.fileId, newId()]));
    await insert(tx.boardNode, document.board.nodes.map((node) => {
      const id = nodeIds.get(node.fileId);
      return id ? { id, campaignId, fileId: fileIds.get(node.fileId)!, x: node.x, y: node.y } : null;
    }));
    await insert(tx.boardEdge, document.board.edges.map((edge) => {
      const fromNodeId = nodeIds.get(edge.fromFileId);
      const toNodeId = nodeIds.get(edge.toFileId);
      return fromNodeId && toNodeId ? { campaignId, fromNodeId, toNodeId, label: edge.label, color: edge.color, description: edge.description, curve: edge.curve ?? 0 } : null;
    }));

    // Alfinetes e grupos são listados pela data de criação: um milissegundo entre eles mantém a ordem.
    const startedAt = Date.now();
    const pinIds = sourceBoardPins.map(newId);
    const groupIds = sourceBoardGroups.map(newId);
    await insert(tx.investigationBoardPin, sourceBoardPins.map((pin, index) => ({ id: pinIds[index]!, campaignId, text: pin.text, x: pin.x, y: pin.y, color: pin.color, createdAt: new Date(startedAt + index) })));
    await insert(tx.investigationBoardGroup, sourceBoardGroups.map((group, index) => ({ id: groupIds[index]!, campaignId, name: group.name, color: group.color, x: group.x, y: group.y, width: group.width, height: group.height, createdAt: new Date(startedAt + index) })));
    await insert(tx.investigationBoardGroupItem, sourceBoardGroups.flatMap((group, index) => group.fileIds.map((fileId) => ({ groupId: groupIds[index]!, fileId }))).map(({ groupId, fileId }) => {
      const boardNodeId = nodeIds.get(fileId);
      return boardNodeId ? { campaignId, groupId, boardNodeId } : null;
    }));

    const viewIds = new Map<string, string>();
    await insert(tx.investigationBoardView, sourceBoardViews.map((view) => {
      const id = availableId(view.id, occupiedBoardViews) ?? newId();
      if (view.id) viewIds.set(view.id, id);
      const { pinIndexes, groupIndexes, ...navigation } = view.snapshot;
      const snapshot = { ...navigation, pinIds: pinIndexes.flatMap((index) => pinIds[index] ?? []), groupIds: groupIndexes.flatMap((index) => groupIds[index] ?? []) };
      return { id, campaignId, name: view.name, kind: view.kind, description: view.description, order: view.order, snapshot: snapshot as unknown as Prisma.InputJsonValue };
    }));

    const hypotheses = sourceHypotheses.map((hypothesis) => ({ hypothesis, id: availableId(hypothesis.id, occupiedHypotheses) ?? newId() }));
    const hypothesisIds = new Map(hypotheses.flatMap(({ hypothesis, id }) => hypothesis.id ? [[hypothesis.id, id] as const] : []));
    await insert(tx.investigationHypothesis, hypotheses.map(({ hypothesis, id }, index) => ({
      id,
      campaignId,
      title: hypothesis.title,
      summary: hypothesis.summary,
      status: hypothesis.status,
      createdAt: dateFromValidated(hypothesis.createdAt, `investigation.hypotheses[${index}].createdAt`),
      updatedAt: dateFromValidated(hypothesis.updatedAt, `investigation.hypotheses[${index}].updatedAt`)
    })));
    await insert(tx.hypothesisEvidence, hypotheses.flatMap(({ hypothesis, id }, index) => hypothesis.evidence.map((evidence, evidenceIndex) => ({ hypothesisId: id, evidence, path: `investigation.hypotheses[${index}].evidence[${evidenceIndex}]` }))).map(({ hypothesisId, evidence, path }) => {
      const fileId = fileIds.get(evidence.fileId);
      if (!fileId) throw new CampaignTransferError({ valid: false, errors: [`${path}.fileId não pôde ser remapeado.`], issues: [], warnings: [], summary: validation.summary });
      return {
        id: availableId(evidence.id, occupiedHypothesisEvidence) ?? newId(),
        hypothesisId,
        fileId,
        stance: evidence.stance,
        note: evidence.note,
        order: evidence.order,
        createdAt: dateFromValidated(evidence.createdAt, `${path}.createdAt`),
        ...(evidence.updatedAt ? { updatedAt: dateFromValidated(evidence.updatedAt, `${path}.updatedAt`) } : {})
      };
    }));

    const sessions = sourceSessions.map((session) => ({ session, id: availableId(session.id, occupiedSessions) ?? newId() }));
    await insert(tx.session, sessions.map(({ session, id }, index) => {
      const status = session.status ?? 'PLANNED';
      return {
        id,
        campaignId,
        name: session.name,
        date: session.date ? dateFromValidated(session.date, `sessions[${index}].date`) : null,
        summary: session.summary,
        checklist: session.checklist as Prisma.InputJsonValue,
        objectives: (session.objectives ?? []) as Prisma.InputJsonValue,
        agenda: (session.agenda ?? []) as Prisma.InputJsonValue,
        postSummary: session.postSummary ?? null,
        status,
        completedAt: status === 'COMPLETED' ? (session.completedAt ? dateFromValidated(session.completedAt, `sessions[${index}].completedAt`) : new Date()) : null,
        order: session.order
      };
    }));
    const linksOf = (pick: (session: (typeof sourceSessions)[number]) => string[] | undefined, ids: Map<string, string>) =>
      sessions.flatMap(({ session, id }) => (pick(session) ?? []).flatMap((sourceId) => {
        const targetId = ids.get(sourceId);
        return targetId ? [{ sessionId: id, targetId }] : [];
      }));
    await insert(tx.sessionFile, linksOf((session) => session.fileIds, fileIds).map(({ sessionId, targetId }) => ({ sessionId, fileId: targetId })));
    await insert(tx.sessionHypothesis, linksOf((session) => session.hypothesisIds, hypothesisIds).map(({ sessionId, targetId }) => ({ sessionId, hypothesisId: targetId })));
    await insert(tx.sessionBoardView, linksOf((session) => session.viewIds, viewIds).map(({ sessionId, targetId }) => ({ sessionId, viewId: targetId })));

    await insert(tx.playerVisibility, document.playerMode.visibility.map((visibility) => {
      const fileId = fileIds.get(visibility.fileId);
      return fileId ? { fileId, isVisible: visibility.isVisible } : null;
    }));
    await tx.playerModeConfig.create({ data: { campaignId, isEnabled: false, shareSlug: null } });

    return campaign;
  }, { timeout: 30_000, maxWait: 10_000 });

  return { campaign: created, validation };
}
