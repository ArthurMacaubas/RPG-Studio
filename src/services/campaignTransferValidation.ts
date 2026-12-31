import type {
  CampaignTransferSummary,
  CampaignTransferValidation,
  CampaignTransferValidationIssue,
  FileType,
  RelationshipImportance,
  RelationshipKind,
  RelationshipVisibility,
  SystemType
} from '@/types';

const SYSTEM_TYPES: SystemType[] = ['ORDEM_PARANORMAL', 'DND_5E', 'CUSTOM'];
const FILE_TYPES: FileType[] = [
  'CAMPAIGN',
  'NPC',
  'CHARACTER',
  'THREAT',
  'PUZZLE',
  'DOCUMENT',
  'CLUE',
  'OBJECT',
  'EVENT',
  'SESSION',
  'MAP',
  'IMAGE',
  'AUDIO',
  'VIDEO',
  'NOTE',
  'LOCATION'
];
export const RELATIONSHIP_KINDS: RelationshipKind[] = [
  'GENERIC',
  'LEADS_TO',
  'BELONGS_TO',
  'CONTAINS',
  'BLOCKS',
  'UNLOCKS'
];
const SUPPORTED_GLOBAL_RELATIONSHIP_TYPE_KEYS = new Set([
  ...RELATIONSHIP_KINDS,
  'KNOWS',
  'SUSPECTS',
  'REVEALS',
  'DEPENDS_ON',
  'CAUSES',
  'CONTRADICTS'
]);
const RELATIONSHIP_IMPORTANCES: RelationshipImportance[] = ['CRITICAL', 'IMPORTANT', 'NORMAL', 'OPTIONAL'];
const RELATIONSHIP_VISIBILITIES: RelationshipVisibility[] = ['GM', 'ALL', 'P1', 'P2', 'P3', 'P4'];
const HYPOTHESIS_STATUSES = new Set(['OPEN', 'SUPPORTED', 'REFUTED', 'RESOLVED']);
const EVIDENCE_STANCES = new Set(['SUPPORTS', 'CONTRADICTS', 'CONTEXT']);
const BOARD_ANNOTATION_COLOR = /^#[0-9a-f]{6}$/i;
const BOARD_VIEW_KINDS = new Set(['SESSION', 'CASE', 'ARC']);
const BOARD_VIEW_SCOPES = new Set(['active', 'archived', 'trash']);
const BOARD_VIEW_FILE_TYPES = new Set(['ALL', ...FILE_TYPES]);
const BOARD_VIEW_LAYER_KEYS = ['files', 'officialRelationships', 'visualEdges', 'evidence', 'hypotheses', 'annotations'] as const;
const BOARD_VIEW_MAX_SNAPSHOT_BYTES = 20_000;
const SESSION_PLANNING_STATUSES = new Set(['PLANNED', 'COMPLETED']);
const SESSION_CHECKLIST_MAX_ITEMS = 80;
const SESSION_PLAN_MAX_ITEMS = 20;
const SESSION_PLAN_ITEM_MAX_TEXT = 240;

export class CampaignTransferError extends Error {
  validation: CampaignTransferValidation;

  constructor(validation: CampaignTransferValidation) {
    super('O arquivo de campanha não passou na validação.');
    this.name = 'CampaignTransferError';
    this.validation = validation;
  }
}

export function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asArray(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function hasNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizedRelationshipTypeKey(value: unknown) {
  return hasNonEmptyString(value) ? value.trim().toUpperCase() : null;
}

export function effectiveRelationshipTypeKey(relationship: Record<string, any>) {
  const typeKey = normalizedRelationshipTypeKey(relationship.typeKey);
  if (typeKey) return typeKey;
  return RELATIONSHIP_KINDS.includes(relationship.kind) ? relationship.kind : null;
}

export function relationshipTypeValidationIssues(document: Record<string, any>, allowedGlobalTypeKeys: ReadonlySet<string>): CampaignTransferValidationIssue[] {
  const issues: CampaignTransferValidationIssue[] = [];
  const declaredTypeKeys = new Set<string>();

  for (const [index, relationshipType] of asArray(document.relationshipTypes).entries()) {
    if (!isRecord(relationshipType) || !hasNonEmptyString(relationshipType.key) || !hasNonEmptyString(relationshipType.name)) {
      issues.push({ path: `relationshipTypes[${index}]`, value: relationshipType, rule: 'relationshipType.key_and_name', message: `relationshipTypes[${index}] precisa conter key e name.` });
      continue;
    }
    const key = normalizedRelationshipTypeKey(relationshipType.key)!;
    if (declaredTypeKeys.has(key)) issues.push({ path: `relationshipTypes[${index}].key`, value: relationshipType.key, rule: 'unique.relationshipType.key', message: `relationshipTypes contém a chave duplicada "${key}".` });
    declaredTypeKeys.add(key);

    if (relationshipType.scope !== undefined && relationshipType.scope !== 'GLOBAL' && relationshipType.scope !== 'CAMPAIGN') {
      issues.push({ path: `relationshipTypes[${index}].scope`, value: relationshipType.scope, rule: 'relationshipType.scope', message: `relationshipTypes[${index}].scope deve ser GLOBAL ou CAMPAIGN.` });
    }
    if (relationshipType.scope === 'GLOBAL' && !allowedGlobalTypeKeys.has(key)) {
      issues.push({ path: `relationshipTypes[${index}].key`, value: key, rule: 'relationshipType.global_exists', message: `relationshipTypes[${index}].key "${key}" é inválida: tipo global não encontrado entre os tipos globais suportados.` });
    }
  }

  for (const [index, relationship] of asArray(document.relationships).entries()) {
    if (!isRecord(relationship)) continue;
    const key = effectiveRelationshipTypeKey(relationship);
    if (!key) continue;
    if (!declaredTypeKeys.has(key) && !allowedGlobalTypeKeys.has(key)) {
      const suppliedKey = hasNonEmptyString(relationship.typeKey) ? relationship.typeKey.trim() : key;
      issues.push({ path: `relationships[${index}].typeKey`, value: suppliedKey, rule: 'reference.relationshipType.exists', message: `relationships[${index}].typeKey "${suppliedKey}" é inválido: tipo não encontrado em relationshipTypes nem entre os tipos globais suportados.` });
    }
  }

  return issues;
}

const ISO_UTC_MILLISECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function addValidationIssue(
  errors: string[],
  issues: CampaignTransferValidationIssue[],
  path: string,
  value: unknown,
  rule: string,
  message: string
) {
  errors.push(message);
  issues.push({ path, value, rule, message });
}

function isStrictExportDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_UTC_MILLISECONDS.test(value) && !Number.isNaN(new Date(value).getTime()) && new Date(value).toISOString() === value;
}

function validateExportDate(
  errors: string[],
  issues: CampaignTransferValidationIssue[],
  path: string,
  value: unknown,
  options: { nullable?: boolean } = {}
) {
  if (options.nullable && (value === null || value === undefined)) return;
  if (!isStrictExportDate(value)) {
    addValidationIssue(errors, issues, path, value, 'date.iso_utc_milliseconds', `${path} contém uma data inválida. O valor precisa estar no formato ISO UTC com milissegundos.`);
  }
}

export function dateFromValidated(value: string, path: string) {
  if (!isStrictExportDate(value)) {
    throw new Error(`${path} deveria ter sido validado antes da importação.`);
  }
  return new Date(value);
}

export function remapCustomSystemData(value: unknown, maps: {
  attributeIds: Map<string, string>;
  skillIds: Map<string, string>;
  classIds: Map<string, string>;
  raceIds: Map<string, string>;
}, key?: string): unknown {
  if (Array.isArray(value)) return value.map((item) => remapCustomSystemData(item, maps, key));
  if (!isRecord(value)) {
    const requiredMap = key === 'classId' ? maps.classIds : key === 'raceId' ? maps.raceIds : key === 'attributeId' ? maps.attributeIds : key === 'skillId' ? maps.skillIds : null;
    if (typeof value === 'string' && requiredMap) {
      const remapped = requiredMap.get(value);
      if (!remapped) throw new Error(`Referência de sistema personalizado sem mapeamento: ${key}=${value}.`);
      return remapped;
    }
    return value;
  }
  const result: Record<string, unknown> = {};
  for (const [childKey, childValue] of Object.entries(value)) {
    const keyMap = childKey === 'attributes' ? maps.attributeIds : childKey === 'skills' || childKey === 'training' ? maps.skillIds : undefined;
    if (keyMap && isRecord(childValue)) {
      result[childKey] = Object.fromEntries(Object.entries(childValue).map(([id, nestedValue]) => {
        const remapped = keyMap.get(id);
        if (!remapped) throw new Error(`Referência de sistema personalizado sem mapeamento: ${childKey}.${id}.`);
        return [remapped, remapCustomSystemData(nestedValue, maps, childKey)];
      }));
    } else {
      result[childKey] = remapCustomSystemData(childValue, maps, childKey);
    }
  }
  return result;
}

function validateCustomSystemDataReferences(
  value: unknown,
  path: string,
  customIds: Map<string, Set<string>>,
  errors: string[],
  issues: CampaignTransferValidationIssue[]
): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => validateCustomSystemDataReferences(item, `${path}[${index}]`, customIds, errors, issues));
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    const targetKind = key === 'classId' ? 'classes' : key === 'raceId' ? 'races' : key === 'attributeId' ? 'attributes' : key === 'skillId' ? 'skills' : null;
    if (targetKind && typeof child === 'string' && !customIds.get(targetKind)?.has(child)) {
      addValidationIssue(errors, issues, `${path}.${key}`, child, `reference.customSystem.${targetKind}`, `${path}.${key} referencia um ID inexistente em customSystem.${targetKind}.`);
      continue;
    }
    if ((key === 'attributes' || key === 'skills' || key === 'training') && isRecord(child)) {
      const targetIds = customIds.get(key === 'training' ? 'skills' : key);
      for (const [referenceId, nested] of Object.entries(child)) {
        if (!targetIds?.has(referenceId)) {
          addValidationIssue(errors, issues, `${path}.${key}.${referenceId}`, referenceId, `reference.customSystem.${key}`, `${path}.${key}.${referenceId} referencia um ID inexistente em customSystem.${key}.`);
        }
        validateCustomSystemDataReferences(nested, `${path}.${key}.${referenceId}`, customIds, errors, issues);
      }
      continue;
    }
    validateCustomSystemDataReferences(child, `${path}.${key}`, customIds, errors, issues);
  }
}

function summaryOf(document: Record<string, any>): CampaignTransferSummary {
  const board = isRecord(document.board) ? document.board : {};
  return {
    files: asArray(document.files).length,
    tags: asArray(document.tags).length,
    relationships: asArray(document.relationships).length,
    sessions: asArray(document.sessions).length,
    timelineEvents: asArray(document.timelineEvents).length,
    boardNodes: asArray(board.nodes).length,
    boardEdges: asArray(board.edges).length,
    boardPins: asArray(board.pins).length,
    boardGroups: asArray(board.groups).length,
    boardViews: asArray(board.views).length
  };
}

function validateFiniteRange(errors: string[], issues: CampaignTransferValidationIssue[], path: string, value: unknown, min: number, max: number, rule: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) addValidationIssue(errors, issues, path, value, rule, `${path} está fora do intervalo permitido.`);
}

function validateBoardViewSnapshot(errors: string[], issues: CampaignTransferValidationIssue[], path: string, snapshot: unknown, pinCount: number, groupCount: number) {
  if (!isRecord(snapshot)) {
    addValidationIssue(errors, issues, path, snapshot, 'shape.boardView.snapshot', `${path} deve ser um objeto.`);
    return;
  }
  try {
    if (JSON.stringify(snapshot).length > BOARD_VIEW_MAX_SNAPSHOT_BYTES) addValidationIssue(errors, issues, path, '[snapshot]', 'max.boardView.snapshot', `${path} excede o limite de tamanho.`);
  } catch {
    addValidationIssue(errors, issues, path, '[snapshot]', 'json.boardView.snapshot', `${path} não é serializável como JSON.`);
  }
  const pan = isRecord(snapshot.pan) ? snapshot.pan : {};
  validateFiniteRange(errors, issues, `${path}.pan.x`, pan.x, -100000, 100000, 'range.boardView.pan.x');
  validateFiniteRange(errors, issues, `${path}.pan.y`, pan.y, -100000, 100000, 'range.boardView.pan.y');
  validateFiniteRange(errors, issues, `${path}.zoom`, snapshot.zoom, 0.3, 2, 'range.boardView.zoom');
  const filters = isRecord(snapshot.filters) ? snapshot.filters : {};
  if (typeof filters.search !== 'string' || filters.search.length > 200) addValidationIssue(errors, issues, `${path}.filters.search`, filters.search, 'max.boardView.search', `${path}.filters.search é inválida ou muito longa.`);
  if (typeof filters.fileType !== 'string' || !BOARD_VIEW_FILE_TYPES.has(filters.fileType)) addValidationIssue(errors, issues, `${path}.filters.fileType`, filters.fileType, 'enum.boardView.fileType', `${path}.filters.fileType contém um tipo inválido.`);
  if (!Array.isArray(filters.tagIds) || filters.tagIds.some((tagId) => typeof tagId !== 'string') || new Set(filters.tagIds).size !== filters.tagIds.length) addValidationIssue(errors, issues, `${path}.filters.tagIds`, filters.tagIds, 'shape.boardView.tagIds', `${path}.filters.tagIds deve ser uma lista de IDs únicos.`);
  if (typeof filters.scope !== 'string' || !BOARD_VIEW_SCOPES.has(filters.scope)) addValidationIssue(errors, issues, `${path}.filters.scope`, filters.scope, 'enum.boardView.scope', `${path}.filters.scope contém um escopo inválido.`);
  if (typeof filters.favoritesOnly !== 'boolean') addValidationIssue(errors, issues, `${path}.filters.favoritesOnly`, filters.favoritesOnly, 'boolean.boardView.favoritesOnly', `${path}.filters.favoritesOnly deve ser booleano.`);
  if (filters.relationshipImportance !== 'ALL' && !RELATIONSHIP_IMPORTANCES.includes(filters.relationshipImportance)) addValidationIssue(errors, issues, `${path}.filters.relationshipImportance`, filters.relationshipImportance, 'enum.boardView.relationshipImportance', `${path}.filters.relationshipImportance é inválida.`);
  if (filters.relationshipVisibility !== 'ALL' && !RELATIONSHIP_VISIBILITIES.includes(filters.relationshipVisibility)) addValidationIssue(errors, issues, `${path}.filters.relationshipVisibility`, filters.relationshipVisibility, 'enum.boardView.relationshipVisibility', `${path}.filters.relationshipVisibility é inválida.`);
  if (filters.hypothesisStatus !== 'ALL' && !HYPOTHESIS_STATUSES.has(filters.hypothesisStatus)) addValidationIssue(errors, issues, `${path}.filters.hypothesisStatus`, filters.hypothesisStatus, 'enum.boardView.hypothesisStatus', `${path}.filters.hypothesisStatus é inválida.`);
  if (filters.evidenceStance !== 'ALL' && !EVIDENCE_STANCES.has(filters.evidenceStance)) addValidationIssue(errors, issues, `${path}.filters.evidenceStance`, filters.evidenceStance, 'enum.boardView.evidenceStance', `${path}.filters.evidenceStance é inválida.`);
  const layers = isRecord(filters.layers) ? filters.layers : {};
  for (const key of BOARD_VIEW_LAYER_KEYS) if (typeof layers[key] !== 'boolean') addValidationIssue(errors, issues, `${path}.filters.layers.${key}`, layers[key], 'boolean.boardView.layer', `${path}.filters.layers.${key} deve ser booleano.`);
  for (const [key, max, label] of [['pinIndexes', pinCount, 'pin'], ['groupIndexes', groupCount, 'group'] as const]) {
    const indexes = snapshot[key];
    if (!Array.isArray(indexes) || indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= max) || new Set(indexes).size !== indexes.length) addValidationIssue(errors, issues, `${path}.${key}`, indexes, `reference.boardView.${label}`, `${path}.${key} contém referências inválidas ou duplicadas.`);
  }
}

function validateSessionPlanItems(
  errors: string[],
  issues: CampaignTransferValidationIssue[],
  path: string,
  value: unknown
) {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    addValidationIssue(errors, issues, path, value, 'shape.sessionPlan.items', `${path} deve ser uma lista.`);
    return;
  }
  const maxItems = path.endsWith('.checklist') ? SESSION_CHECKLIST_MAX_ITEMS : SESSION_PLAN_MAX_ITEMS;
  if (value.length > maxItems) addValidationIssue(errors, issues, path, value.length, 'max.sessionPlan.items', `${path} pode conter no máximo ${maxItems} itens.`);
  for (const [index, item] of value.entries()) {
    const itemPath = `${path}[${index}]`;
    if (!isRecord(item) || !hasNonEmptyString(item.label)) {
      addValidationIssue(errors, issues, `${itemPath}.label`, isRecord(item) ? item.label : item, 'required.sessionPlan.item.label', `${itemPath}.label é obrigatório.`);
      continue;
    }
    if (item.label.trim().length > SESSION_PLAN_ITEM_MAX_TEXT) addValidationIssue(errors, issues, `${itemPath}.label`, item.label, 'max.sessionPlan.item.label', `${itemPath}.label pode ter no máximo ${SESSION_PLAN_ITEM_MAX_TEXT} caracteres.`);
    if (item.id !== undefined && !hasNonEmptyString(item.id)) addValidationIssue(errors, issues, `${itemPath}.id`, item.id, 'format.sessionPlan.item.id', `${itemPath}.id é inválido.`);
    if (item.done !== undefined && typeof item.done !== 'boolean') addValidationIssue(errors, issues, `${itemPath}.done`, item.done, 'boolean.sessionPlan.item.done', `${itemPath}.done deve ser booleano.`);
  }
}

function validateSessionIdList(
  errors: string[],
  issues: CampaignTransferValidationIssue[],
  path: string,
  value: unknown,
  availableIds: ReadonlySet<string>,
  referenceRule: string
) {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    addValidationIssue(errors, issues, path, value, 'shape.sessionPlan.references', `${path} deve ser uma lista.`);
    return;
  }
  const seen = new Set<string>();
  for (const [index, id] of value.entries()) {
    const itemPath = `${path}[${index}]`;
    if (!hasNonEmptyString(id) || seen.has(id)) {
      addValidationIssue(errors, issues, itemPath, id, 'unique.sessionPlan.reference', `${itemPath} deve conter IDs únicos e não vazios.`);
      continue;
    }
    seen.add(id);
    if (!availableIds.has(id)) addValidationIssue(errors, issues, itemPath, id, referenceRule, `${itemPath} referencia uma entidade inexistente.`);
  }
}

export function validateCampaignExportDocument(input: unknown): CampaignTransferValidation {
  const errors: string[] = [];
  const issues: CampaignTransferValidationIssue[] = [];
  const warnings: string[] = [];
  const document = isRecord(input) ? input : {};
  const summary = summaryOf(document);

  if (!isRecord(input)) {
    errors.push('O documento precisa ser um objeto JSON.');
    return { valid: false, errors, issues, warnings, summary };
  }
  if (document.format !== 'rpg-campaign-studio') errors.push('O campo "format" deve ser "rpg-campaign-studio".');
  if (document.version !== 1) errors.push('A versão do template deve ser 1.');
  validateExportDate(errors, issues, 'exportedAt', document.exportedAt);
  if (!isRecord(document.campaign)) {
    errors.push('O campo "campaign" é obrigatório e deve ser um objeto.');
  } else {
    if (!hasNonEmptyString(document.campaign.name)) errors.push('A campanha precisa de um nome.');
    if (!SYSTEM_TYPES.includes(document.campaign.system)) errors.push('O sistema da campanha é inválido.');
  }

  const files = asArray(document.files);
  const fileIds = new Set<string>();
  for (const [index, file] of files.entries()) {
    if (!isRecord(file)) {
      errors.push(`files[${index}] precisa ser um objeto.`);
      continue;
    }
    if (!hasNonEmptyString(file.id)) errors.push(`files[${index}].id é obrigatório.`);
    if (hasNonEmptyString(file.id)) {
      if (fileIds.has(file.id)) errors.push(`O ID de arquivo "${file.id}" aparece mais de uma vez.`);
      fileIds.add(file.id);
    }
    if (!FILE_TYPES.includes(file.type)) errors.push(`files[${index}].type contém um tipo inválido.`);
    if (!hasNonEmptyString(file.name)) errors.push(`files[${index}].name é obrigatório.`);
    validateExportDate(errors, issues, `files[${index}].createdAt`, file.createdAt);
    validateExportDate(errors, issues, `files[${index}].updatedAt`, file.updatedAt);
    validateExportDate(errors, issues, `files[${index}].trashedAt`, file.trashedAt, { nullable: true });
    if (file.data !== undefined && !isRecord(file.data)) errors.push(`files[${index}].data deve ser um objeto JSON.`);
    if (file.tags !== undefined && !Array.isArray(file.tags)) errors.push(`files[${index}].tags deve ser uma lista.`);
    if (file.attachments !== undefined && !Array.isArray(file.attachments)) errors.push(`files[${index}].attachments deve ser uma lista.`);
    if (file.comments !== undefined && !Array.isArray(file.comments)) errors.push(`files[${index}].comments deve ser uma lista.`);
    if (file.history !== undefined && !Array.isArray(file.history)) errors.push(`files[${index}].history deve ser uma lista.`);
    for (const [attachmentIndex, attachment] of asArray(file.attachments).entries()) {
      if (!isRecord(attachment) || !hasNonEmptyString(attachment.url)) errors.push(`files[${index}].attachments[${attachmentIndex}].url é obrigatório.`);
      if (isRecord(attachment)) validateExportDate(errors, issues, `files[${index}].attachments[${attachmentIndex}].createdAt`, attachment.createdAt);
    }
    for (const [commentIndex, comment] of asArray(file.comments).entries()) {
      if (!isRecord(comment) || !hasNonEmptyString(comment.body) || !hasNonEmptyString(comment.createdAt)) errors.push(`files[${index}].comments[${commentIndex}] precisa conter body e createdAt.`);
      if (isRecord(comment)) validateExportDate(errors, issues, `files[${index}].comments[${commentIndex}].createdAt`, comment.createdAt);
    }
    for (const [historyIndex, history] of asArray(file.history).entries()) {
      if (!isRecord(history) || !hasNonEmptyString(history.action) || !hasNonEmptyString(history.createdAt)) errors.push(`files[${index}].history[${historyIndex}] precisa conter action e createdAt.`);
      if (isRecord(history)) validateExportDate(errors, issues, `files[${index}].history[${historyIndex}].createdAt`, history.createdAt);
    }
  }

  const tags = asArray(document.tags);
  const tagIds = new Set<string>();
  for (const [index, tag] of tags.entries()) {
    if (!isRecord(tag) || !hasNonEmptyString(tag.id) || !hasNonEmptyString(tag.name)) {
      errors.push(`tags[${index}] precisa conter id e name.`);
      continue;
    }
    if (tagIds.has(tag.id)) errors.push(`O ID de tag "${tag.id}" aparece mais de uma vez.`);
    tagIds.add(tag.id);
  }
  for (const [fileIndex, file] of files.entries()) {
    if (!isRecord(file)) continue;
    for (const [tagIndex, tagId] of asArray(file.tags).entries()) {
      if (!tagIds.has(tagId)) addValidationIssue(errors, issues, `files[${fileIndex}].tags[${tagIndex}]`, tagId, 'reference.tag.exists', `files[${fileIndex}].tags[${tagIndex}] referencia uma tag inexistente.`);
    }
  }

  const relationshipTypeIssues = relationshipTypeValidationIssues(document, SUPPORTED_GLOBAL_RELATIONSHIP_TYPE_KEYS);
  issues.push(...relationshipTypeIssues);
  errors.push(...relationshipTypeIssues.map((issue) => issue.message));

  const relationships = asArray(document.relationships);
  const relationshipIds = new Set<string>();
  const relationshipKeys = new Set<string>();
  for (const [index, relationship] of relationships.entries()) {
    if (!isRecord(relationship)) {
      errors.push(`relationships[${index}] precisa ser um objeto.`);
      continue;
    }
    if (!fileIds.has(relationship.fromId)) addValidationIssue(errors, issues, `relationships[${index}].fromId`, relationship.fromId, 'reference.file.exists', `relationships[${index}].fromId referencia um arquivo inexistente.`);
    if (!fileIds.has(relationship.toId)) addValidationIssue(errors, issues, `relationships[${index}].toId`, relationship.toId, 'reference.file.exists', `relationships[${index}].toId referencia um arquivo inexistente.`);
    if (relationship.fromId === relationship.toId) errors.push(`relationships[${index}] não pode ligar um arquivo a ele mesmo.`);
    if (!hasNonEmptyString(relationship.typeKey) && !RELATIONSHIP_KINDS.includes(relationship.kind)) errors.push(`relationships[${index}] precisa conter typeKey ou um kind legado válido.`);
    if (relationship.typeKey !== undefined && !hasNonEmptyString(relationship.typeKey)) errors.push(`relationships[${index}].typeKey é inválido.`);
    if (relationship.importance !== undefined && !RELATIONSHIP_IMPORTANCES.includes(relationship.importance)) errors.push(`relationships[${index}].importance é inválido.`);
    if (relationship.visibility !== undefined && !RELATIONSHIP_VISIBILITIES.includes(relationship.visibility)) errors.push(`relationships[${index}].visibility é inválido.`);
    validateExportDate(errors, issues, `relationships[${index}].createdAt`, relationship.createdAt);
    if (relationship.updatedAt !== undefined) validateExportDate(errors, issues, `relationships[${index}].updatedAt`, relationship.updatedAt);
    if (relationship.id !== undefined && !hasNonEmptyString(relationship.id)) errors.push(`relationships[${index}].id é inválido.`);
    if (hasNonEmptyString(relationship.id)) {
      if (relationshipIds.has(relationship.id)) errors.push(`O ID de relacionamento "${relationship.id}" aparece mais de uma vez.`);
      relationshipIds.add(relationship.id);
    }
    const relationshipKey = `${relationship.fromId}:${relationship.toId}:${effectiveRelationshipTypeKey(relationship)}`;
    if (relationshipKeys.has(relationshipKey)) errors.push(`relationships[${index}] duplica origem, destino e tipo de outra relação.`);
    relationshipKeys.add(relationshipKey);
  }

  const customSystem = isRecord(document.customSystem) ? document.customSystem : {};
  if (!Array.isArray(customSystem.attributes)) errors.push('customSystem.attributes deve ser uma lista.');
  if (!Array.isArray(customSystem.skills)) errors.push('customSystem.skills deve ser uma lista.');
  if (!Array.isArray(customSystem.classes)) errors.push('customSystem.classes deve ser uma lista.');
  if (!Array.isArray(customSystem.races)) errors.push('customSystem.races deve ser uma lista.');
  const customIds = new Map<string, Set<string>>();
  for (const [kind, items] of Object.entries({
    attributes: asArray(customSystem.attributes),
    skills: asArray(customSystem.skills),
    classes: asArray(customSystem.classes),
    races: asArray(customSystem.races)
  })) {
    const ids = new Set<string>();
    customIds.set(kind, ids);
    for (const [index, item] of items.entries()) {
      if (!isRecord(item) || !hasNonEmptyString(item.id) || !hasNonEmptyString(item.name)) {
        errors.push(`customSystem.${kind}[${index}] precisa conter id e name.`);
        continue;
      }
      if (ids.has(item.id)) errors.push(`O ID "${item.id}" aparece mais de uma vez em customSystem.${kind}.`);
      ids.add(item.id);
    }
  }
  for (const [index, skill] of asArray(customSystem.skills).entries()) {
    if (isRecord(skill) && skill.linkedAttr && !customIds.get('attributes')?.has(skill.linkedAttr)) {
      addValidationIssue(errors, issues, `customSystem.skills[${index}].linkedAttr`, skill.linkedAttr, 'reference.customSystem.attributes', `customSystem.skills[${index}].linkedAttr referencia um atributo inexistente.`);
    }
  }
  if (document.campaign.system === 'CUSTOM') {
    for (const [fileIndex, file] of files.entries()) {
      if (isRecord(file) && isRecord(file.data)) validateCustomSystemDataReferences(file.data, `files[${fileIndex}].data`, customIds, errors, issues);
    }
  }

  const briefing = document.briefing;
  if (briefing !== undefined && briefing !== null) {
    const briefingPath = 'briefing';
    if (!isRecord(briefing)) {
      addValidationIssue(errors, issues, briefingPath, briefing, 'shape.briefing', 'briefing deve ser um objeto quando informado.');
    } else {
      if (!hasNonEmptyString(briefing.title)) addValidationIssue(errors, issues, `${briefingPath}.title`, briefing.title, 'required.briefing.title', 'briefing.title é obrigatório.');
      if (typeof briefing.title === 'string' && briefing.title.trim().length > 160) addValidationIssue(errors, issues, `${briefingPath}.title`, briefing.title, 'max.briefing.title', 'briefing.title pode ter no máximo 160 caracteres.');
      if (!hasNonEmptyString(briefing.body)) addValidationIssue(errors, issues, `${briefingPath}.body`, briefing.body, 'required.briefing.body', 'briefing.body é obrigatório.');
      if (typeof briefing.body === 'string' && briefing.body.trim().length > 20000) addValidationIssue(errors, issues, `${briefingPath}.body`, briefing.body, 'max.briefing.body', 'briefing.body pode ter no máximo 20000 caracteres.');
      if (briefing.isPublished !== undefined && typeof briefing.isPublished !== 'boolean') addValidationIssue(errors, issues, `${briefingPath}.isPublished`, briefing.isPublished, 'boolean.briefing.isPublished', 'briefing.isPublished deve ser booleano.');
      if (briefing.createdAt !== undefined) validateExportDate(errors, issues, `${briefingPath}.createdAt`, briefing.createdAt);
      if (briefing.updatedAt !== undefined) validateExportDate(errors, issues, `${briefingPath}.updatedAt`, briefing.updatedAt);
      if (briefing.isPublished === true) warnings.push('A publicação do briefing será importada desativada e exigirá nova ação do Mestre.');
    }
  }

  const folders = asArray(document.favoriteFolders);
  for (const [index, folder] of folders.entries()) {
    if (!isRecord(folder) || !hasNonEmptyString(folder.name)) errors.push(`favoriteFolders[${index}] precisa conter name.`);
    for (const [entryIndex, entry] of (isRecord(folder) ? asArray(folder.entries) : []).entries()) {
      if (!isRecord(entry) || !fileIds.has(entry.fileId)) addValidationIssue(errors, issues, `favoriteFolders[${index}].entries[${entryIndex}].fileId`, isRecord(entry) ? entry.fileId : entry, 'reference.file.exists', `favoriteFolders[${index}].entries[${entryIndex}].fileId referencia um arquivo inexistente.`);
    }
  }

  const boardViewIds = new Set<string>();
  const investigationHypothesisIds = new Set<string>();
  for (const [index, event] of asArray(document.timelineEvents).entries()) {
    if (!isRecord(event) || !hasNonEmptyString(event.title) || !hasNonEmptyString(event.happenedAt)) {
      errors.push(`timelineEvents[${index}] precisa conter title e happenedAt.`);
    }
    if (isRecord(event)) validateExportDate(errors, issues, `timelineEvents[${index}].happenedAt`, event.happenedAt);
    if (isRecord(event) && event.fileId !== null && event.fileId !== undefined && !fileIds.has(event.fileId)) {
      addValidationIssue(errors, issues, `timelineEvents[${index}].fileId`, event.fileId, 'reference.file.exists', `timelineEvents[${index}].fileId referencia um arquivo inexistente.`);
    }
    if (isRecord(event) && event.isPublished !== undefined && typeof event.isPublished !== 'boolean') addValidationIssue(errors, issues, `timelineEvents[${index}].isPublished`, event.isPublished, 'boolean.timelineEvent.isPublished', `timelineEvents[${index}].isPublished deve ser booleano.`);
  }

  const board = isRecord(document.board) ? document.board : {};
  const boardNodeIds = new Set<string>();
  for (const [index, node] of asArray(board.nodes).entries()) {
    if (!isRecord(node) || !fileIds.has(node.fileId)) addValidationIssue(errors, issues, `board.nodes[${index}].fileId`, isRecord(node) ? node.fileId : node, 'reference.file.exists', `board.nodes[${index}].fileId referencia um arquivo inexistente.`);
    if (isRecord(node) && boardNodeIds.has(node.fileId)) errors.push(`O arquivo "${node.fileId}" aparece duas vezes no quadro.`);
    if (isRecord(node)) boardNodeIds.add(node.fileId);
  }
  for (const [index, edge] of asArray(board.edges).entries()) {
    if (!isRecord(edge) || !boardNodeIds.has(edge.fromFileId) || !boardNodeIds.has(edge.toFileId)) {
      addValidationIssue(errors, issues, `board.edges[${index}]`, edge, 'reference.boardNode.exists', `board.edges[${index}] referencia um nó inexistente.`);
    }
    if (isRecord(edge) && edge.curve !== undefined && (!Number.isFinite(edge.curve) || edge.curve < -180 || edge.curve > 180)) {
      addValidationIssue(errors, issues, `board.edges[${index}].curve`, edge.curve, 'range.boardEdge.curve', `board.edges[${index}].curve precisa ser um número entre -180 e 180.`);
    }
  }

  for (const [index, pin] of asArray(board.pins).entries()) {
    const path = `board.pins[${index}]`;
    if (!isRecord(pin) || !hasNonEmptyString(pin.text)) addValidationIssue(errors, issues, `${path}.text`, isRecord(pin) ? pin.text : pin, 'required.boardPin.text', `${path}.text é obrigatório.`);
    if (isRecord(pin) && typeof pin.text === 'string' && pin.text.trim().length > 280) addValidationIssue(errors, issues, `${path}.text`, pin.text, 'max.boardPin.text', `${path}.text pode ter no máximo 280 caracteres.`);
    if (!isRecord(pin) || !Number.isFinite(pin.x) || Math.abs(pin.x) > 100000) addValidationIssue(errors, issues, `${path}.x`, isRecord(pin) ? pin.x : pin, 'range.boardPin.x', `${path}.x está fora do intervalo permitido.`);
    if (!isRecord(pin) || !Number.isFinite(pin.y) || Math.abs(pin.y) > 100000) addValidationIssue(errors, issues, `${path}.y`, isRecord(pin) ? pin.y : pin, 'range.boardPin.y', `${path}.y está fora do intervalo permitido.`);
    if (!isRecord(pin) || !BOARD_ANNOTATION_COLOR.test(pin.color)) addValidationIssue(errors, issues, `${path}.color`, isRecord(pin) ? pin.color : pin, 'format.boardPin.color', `${path}.color precisa estar no formato hexadecimal #RRGGBB.`);
  }

  for (const [index, group] of asArray(board.groups).entries()) {
    const path = `board.groups[${index}]`;
    if (!isRecord(group) || !hasNonEmptyString(group.name)) addValidationIssue(errors, issues, `${path}.name`, isRecord(group) ? group.name : group, 'required.boardGroup.name', `${path}.name é obrigatório.`);
    if (isRecord(group) && typeof group.name === 'string' && group.name.trim().length > 120) addValidationIssue(errors, issues, `${path}.name`, group.name, 'max.boardGroup.name', `${path}.name pode ter no máximo 120 caracteres.`);
    if (!isRecord(group) || !BOARD_ANNOTATION_COLOR.test(group.color)) addValidationIssue(errors, issues, `${path}.color`, isRecord(group) ? group.color : group, 'format.boardGroup.color', `${path}.color precisa estar no formato hexadecimal #RRGGBB.`);
    for (const [field, value] of [['x', isRecord(group) ? group.x : undefined], ['y', isRecord(group) ? group.y : undefined]] as const) {
      if (!Number.isFinite(value) || Math.abs(value) > 100000) addValidationIssue(errors, issues, `${path}.${field}`, value, `range.boardGroup.${field}`, `${path}.${field} está fora do intervalo permitido.`);
    }
    for (const [field, value] of [['width', isRecord(group) ? group.width : undefined], ['height', isRecord(group) ? group.height : undefined]] as const) {
      if (!Number.isFinite(value) || value < 80 || value > 5000) addValidationIssue(errors, issues, `${path}.${field}`, value, `range.boardGroup.${field}`, `${path}.${field} precisa estar entre 80 e 5000.`);
    }
    if (!isRecord(group) || !Array.isArray(group.fileIds)) {
      addValidationIssue(errors, issues, `${path}.fileIds`, isRecord(group) ? group.fileIds : group, 'shape.boardGroup.fileIds', `${path}.fileIds deve ser uma lista.`);
    } else {
      const groupFileIds = new Set<string>();
      for (const [fileIndex, fileId] of group.fileIds.entries()) {
        if (typeof fileId !== 'string' || !boardNodeIds.has(fileId)) addValidationIssue(errors, issues, `${path}.fileIds[${fileIndex}]`, fileId, 'reference.boardNode.exists', `${path}.fileIds[${fileIndex}] referencia um nó inexistente.`);
        if (groupFileIds.has(fileId)) addValidationIssue(errors, issues, `${path}.fileIds[${fileIndex}]`, fileId, 'unique.boardGroup.fileId', `${path}.fileIds[${fileIndex}] aparece mais de uma vez.`);
        groupFileIds.add(fileId);
      }
    }
  }

  const viewNames = new Set<string>();
  for (const [index, view] of asArray(board.views).entries()) {
    const path = `board.views[${index}]`;
    if (!isRecord(view)) {
      addValidationIssue(errors, issues, path, view, 'shape.boardView', `${path} precisa ser um objeto.`);
      continue;
    }
    if (view.id !== undefined && !hasNonEmptyString(view.id)) addValidationIssue(errors, issues, `${path}.id`, view.id, 'format.boardView.id', `${path}.id é inválido.`);
    if (hasNonEmptyString(view.id)) {
      if (boardViewIds.has(view.id)) addValidationIssue(errors, issues, `${path}.id`, view.id, 'unique.boardView.id', `${path}.id aparece mais de uma vez.`);
      boardViewIds.add(view.id);
    }
    if (!hasNonEmptyString(view.name)) addValidationIssue(errors, issues, `${path}.name`, view.name, 'required.boardView.name', `${path}.name é obrigatório.`);
    if (typeof view.name === 'string' && view.name.trim().length > 120) addValidationIssue(errors, issues, `${path}.name`, view.name, 'max.boardView.name', `${path}.name pode ter no máximo 120 caracteres.`);
    const normalizedName = typeof view.name === 'string' ? view.name.trim().toLocaleLowerCase() : '';
    if (normalizedName && viewNames.has(normalizedName)) addValidationIssue(errors, issues, `${path}.name`, view.name, 'unique.boardView.name', `${path}.name duplica outra vista.`);
    if (normalizedName) viewNames.add(normalizedName);
    if (!BOARD_VIEW_KINDS.has(view.kind)) addValidationIssue(errors, issues, `${path}.kind`, view.kind, 'enum.boardView.kind', `${path}.kind contém um tipo inválido.`);
    if (view.description !== null && view.description !== undefined && (typeof view.description !== 'string' || view.description.trim().length > 1000)) addValidationIssue(errors, issues, `${path}.description`, view.description, 'max.boardView.description', `${path}.description é inválida ou muito longa.`);
    if (!Number.isInteger(view.order) || view.order < 0) addValidationIssue(errors, issues, `${path}.order`, view.order, 'range.boardView.order', `${path}.order precisa ser um inteiro não negativo.`);
    validateBoardViewSnapshot(errors, issues, `${path}.snapshot`, view.snapshot, asArray(board.pins).length, asArray(board.groups).length);
  }

  const playerMode = isRecord(document.playerMode) ? document.playerMode : {};
  if (playerMode.isEnabled === true) warnings.push('O Modo Jogador será importado desligado por segurança.');
  const visibilityFileIds = new Set<string>();
  for (const [index, visibility] of asArray(playerMode.visibility).entries()) {
    if (!isRecord(visibility) || !fileIds.has(visibility.fileId)) addValidationIssue(errors, issues, `playerMode.visibility[${index}].fileId`, isRecord(visibility) ? visibility.fileId : visibility, 'reference.file.exists', `playerMode.visibility[${index}].fileId referencia um arquivo inexistente.`);
    if (isRecord(visibility) && visibilityFileIds.has(visibility.fileId)) addValidationIssue(errors, issues, `playerMode.visibility[${index}].fileId`, visibility.fileId, 'unique.playerModeVisibility.fileId', `playerMode.visibility[${index}].fileId aparece mais de uma vez.`);
    if (isRecord(visibility)) visibilityFileIds.add(visibility.fileId);
  }

  const investigation = document.investigation;
  if (investigation !== undefined) {
    if (!isRecord(investigation) || !Array.isArray(investigation.hypotheses)) {
      addValidationIssue(errors, issues, 'investigation.hypotheses', investigation, 'shape.investigation.hypotheses', 'investigation.hypotheses deve ser uma lista quando informada.');
    } else {
      const hypothesisIds = investigationHypothesisIds;
      for (const [hypothesisIndex, hypothesis] of investigation.hypotheses.entries()) {
        const hypothesisPath = `investigation.hypotheses[${hypothesisIndex}]`;
        if (!isRecord(hypothesis)) {
          addValidationIssue(errors, issues, hypothesisPath, hypothesis, 'shape.investigation.hypothesis', `${hypothesisPath} precisa ser um objeto.`);
          continue;
        }
        if (!hasNonEmptyString(hypothesis.title)) addValidationIssue(errors, issues, `${hypothesisPath}.title`, hypothesis.title, 'required.investigation.hypothesis.title', `${hypothesisPath}.title é obrigatório.`);
        if (typeof hypothesis.title === 'string' && hypothesis.title.trim().length > 200) addValidationIssue(errors, issues, `${hypothesisPath}.title`, hypothesis.title, 'max.investigation.hypothesis.title', `${hypothesisPath}.title pode ter no máximo 200 caracteres.`);
        if (hypothesis.summary !== undefined && hypothesis.summary !== null && (typeof hypothesis.summary !== 'string' || hypothesis.summary.trim().length > 4000)) addValidationIssue(errors, issues, `${hypothesisPath}.summary`, hypothesis.summary, 'max.investigation.hypothesis.summary', `${hypothesisPath}.summary é inválido ou muito longo.`);
        if (!HYPOTHESIS_STATUSES.has(hypothesis.status)) addValidationIssue(errors, issues, `${hypothesisPath}.status`, hypothesis.status, 'enum.investigation.hypothesis.status', `${hypothesisPath}.status contém um estado inválido.`);
        validateExportDate(errors, issues, `${hypothesisPath}.createdAt`, hypothesis.createdAt);
        validateExportDate(errors, issues, `${hypothesisPath}.updatedAt`, hypothesis.updatedAt);
        if (hypothesis.id !== undefined && !hasNonEmptyString(hypothesis.id)) addValidationIssue(errors, issues, `${hypothesisPath}.id`, hypothesis.id, 'id.investigation.hypothesis', `${hypothesisPath}.id é inválido.`);
        if (hasNonEmptyString(hypothesis.id)) {
          if (hypothesisIds.has(hypothesis.id)) addValidationIssue(errors, issues, `${hypothesisPath}.id`, hypothesis.id, 'unique.investigation.hypothesis.id', `${hypothesisPath}.id aparece mais de uma vez.`);
          hypothesisIds.add(hypothesis.id);
        }
        if (!Array.isArray(hypothesis.evidence)) {
          addValidationIssue(errors, issues, `${hypothesisPath}.evidence`, hypothesis.evidence, 'shape.investigation.hypothesis.evidence', `${hypothesisPath}.evidence deve ser uma lista.`);
          continue;
        }
        const evidenceFileIds = new Set<string>();
        const evidenceIds = new Set<string>();
        for (const [evidenceIndex, evidence] of hypothesis.evidence.entries()) {
          const evidencePath = `${hypothesisPath}.evidence[${evidenceIndex}]`;
          if (!isRecord(evidence)) {
            addValidationIssue(errors, issues, evidencePath, evidence, 'shape.investigation.evidence', `${evidencePath} precisa ser um objeto.`);
            continue;
          }
          if (!hasNonEmptyString(evidence.fileId)) addValidationIssue(errors, issues, `${evidencePath}.fileId`, evidence.fileId, 'required.investigation.evidence.fileId', `${evidencePath}.fileId é obrigatório.`);
          else {
            if (!fileIds.has(evidence.fileId)) addValidationIssue(errors, issues, `${evidencePath}.fileId`, evidence.fileId, 'reference.file.exists', `${evidencePath}.fileId referencia um arquivo inexistente.`);
            if (evidenceFileIds.has(evidence.fileId)) addValidationIssue(errors, issues, `${evidencePath}.fileId`, evidence.fileId, 'unique.investigation.evidence.fileId', `${evidencePath}.fileId aparece mais de uma vez na mesma hipótese.`);
            evidenceFileIds.add(evidence.fileId);
          }
          if (!EVIDENCE_STANCES.has(evidence.stance)) addValidationIssue(errors, issues, `${evidencePath}.stance`, evidence.stance, 'enum.investigation.evidence.stance', `${evidencePath}.stance contém uma posição inválida.`);
          if (evidence.note !== undefined && evidence.note !== null && (typeof evidence.note !== 'string' || evidence.note.trim().length > 1000)) addValidationIssue(errors, issues, `${evidencePath}.note`, evidence.note, 'max.investigation.evidence.note', `${evidencePath}.note é inválida ou muito longa.`);
          if (!Number.isInteger(evidence.order) || evidence.order < 0) addValidationIssue(errors, issues, `${evidencePath}.order`, evidence.order, 'range.investigation.evidence.order', `${evidencePath}.order precisa ser um inteiro não negativo.`);
          validateExportDate(errors, issues, `${evidencePath}.createdAt`, evidence.createdAt);
          if (evidence.updatedAt !== undefined) validateExportDate(errors, issues, `${evidencePath}.updatedAt`, evidence.updatedAt);
          if (evidence.id !== undefined && !hasNonEmptyString(evidence.id)) addValidationIssue(errors, issues, `${evidencePath}.id`, evidence.id, 'id.investigation.evidence', `${evidencePath}.id é inválido.`);
          if (hasNonEmptyString(evidence.id)) {
            if (evidenceIds.has(evidence.id)) addValidationIssue(errors, issues, `${evidencePath}.id`, evidence.id, 'unique.investigation.evidence.id', `${evidencePath}.id aparece mais de uma vez na hipótese.`);
            evidenceIds.add(evidence.id);
          }
        }
      }
    }
  }

  const sessionIds = new Set<string>();
  for (const [index, session] of asArray(document.sessions).entries()) {
    const path = `sessions[${index}]`;
    if (!isRecord(session) || !hasNonEmptyString(session.name)) errors.push(`${path} precisa conter name.`);
    if (!isRecord(session)) continue;
    if (session.id !== undefined && !hasNonEmptyString(session.id)) addValidationIssue(errors, issues, `${path}.id`, session.id, 'format.session.id', `${path}.id é inválido.`);
    if (hasNonEmptyString(session.id)) {
      if (sessionIds.has(session.id)) addValidationIssue(errors, issues, `${path}.id`, session.id, 'unique.session.id', `${path}.id aparece mais de uma vez.`);
      sessionIds.add(session.id);
    }
    validateExportDate(errors, issues, `${path}.date`, session.date, { nullable: true });
    if (session.summary !== undefined && session.summary !== null && (typeof session.summary !== 'string' || session.summary.trim().length > 4000)) addValidationIssue(errors, issues, `${path}.summary`, session.summary, 'max.session.summary', `${path}.summary é inválido ou muito longo.`);
    if (session.postSummary !== undefined && session.postSummary !== null && (typeof session.postSummary !== 'string' || session.postSummary.trim().length > 20000)) addValidationIssue(errors, issues, `${path}.postSummary`, session.postSummary, 'max.session.postSummary', `${path}.postSummary é inválido ou muito longo.`);
    if (!Number.isInteger(session.order) || session.order < 0) addValidationIssue(errors, issues, `${path}.order`, session.order, 'range.session.order', `${path}.order precisa ser um inteiro não negativo.`);
    if (session.status !== undefined && !SESSION_PLANNING_STATUSES.has(session.status)) addValidationIssue(errors, issues, `${path}.status`, session.status, 'enum.session.status', `${path}.status contém um estado inválido.`);
    if (session.completedAt !== undefined) validateExportDate(errors, issues, `${path}.completedAt`, session.completedAt, { nullable: true });
    validateSessionPlanItems(errors, issues, `${path}.checklist`, session.checklist);
    validateSessionPlanItems(errors, issues, `${path}.objectives`, session.objectives);
    validateSessionPlanItems(errors, issues, `${path}.agenda`, session.agenda);
    for (const [fileIndex, fileId] of asArray(session.fileIds).entries()) {
      if (!fileIds.has(fileId)) addValidationIssue(errors, issues, `${path}.fileIds[${fileIndex}]`, fileId, 'reference.file.exists', `${path}.fileIds[${fileIndex}] referencia um arquivo inexistente.`);
    }
    validateSessionIdList(errors, issues, `${path}.hypothesisIds`, session.hypothesisIds, investigationHypothesisIds, 'reference.session.hypothesis.exists');
    validateSessionIdList(errors, issues, `${path}.viewIds`, session.viewIds, boardViewIds, 'reference.session.view.exists');
  }

  return { valid: errors.length === 0, errors, issues, warnings, summary };
}
