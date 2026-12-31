import type { relationshipsApi } from '@/lib/api';
import type { RelationshipImportance, RelationshipVisibility } from '@/types';

export type OfficialRelationship = Awaited<ReturnType<typeof relationshipsApi.graph>>['edges'][number];

export const OFFICIAL_IMPORTANCE_LABELS: Record<RelationshipImportance, string> = { CRITICAL: 'Crítica', IMPORTANT: 'Importante', NORMAL: 'Normal', OPTIONAL: 'Opcional' };
export const OFFICIAL_VISIBILITY_LABELS: Record<RelationshipVisibility, string> = { GM: 'Somente Mestre', ALL: 'Mestre e jogadores', P1: 'Somente P1', P2: 'Somente P2', P3: 'Somente P3', P4: 'Somente P4' };

export function officialRelationshipLabel(relationship: OfficialRelationship) {
  return relationship.type.name;
}

/** Ligações que impedem algo ("Bloqueia", "Impede") aparecem tracejadas e na cor de perigo. */
export const blocksPath = (relationship: OfficialRelationship) => /^(bloque|imped)/i.test(relationship.type.name);
