import type { CampaignFile, FileType, RelationshipImportance } from '@/types';

export const IMPORTANCE_LABELS: Record<RelationshipImportance, string> = { CRITICAL: 'Crítica', IMPORTANT: 'Importante', NORMAL: 'Normal', OPTIONAL: 'Opcional' };
const ORDER: RelationshipImportance[] = ['CRITICAL', 'IMPORTANT', 'NORMAL', 'OPTIONAL'];

export type FileLink = { id: string; direction: 'out' | 'in' | 'both'; text: string; importance: RelationshipImportance; file: { id: string; name: string; type: FileType } };

/** Todas as ligações do arquivo, das críticas às opcionais. */
export function linksOf(file: Pick<CampaignFile, 'relationshipsFrom' | 'relationshipsTo'>): FileLink[] {
  const outgoing = (file.relationshipsFrom ?? []).map((item) => ({ item, other: item.to, way: 'out' as const }));
  const incoming = (file.relationshipsTo ?? []).map((item) => ({ item, other: item.from, way: 'in' as const }));
  return [...outgoing, ...incoming]
    .flatMap(({ item, other, way }): FileLink[] => {
      if (!other) return [];
      const direction = item.type?.directional === false ? 'both' : way;
      const name = (item.label || item.type?.name || 'Ligação').toLocaleLowerCase('pt-BR');
      return [{ id: item.id, direction, text: direction === 'in' ? `chega por: ${name}` : name, importance: item.importance, file: other }];
    })
    .sort((a, b) => ORDER.indexOf(a.importance) - ORDER.indexOf(b.importance) || a.file.name.localeCompare(b.file.name, 'pt-BR'));
}
