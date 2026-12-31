import { FILE_TYPE_LABELS, type CampaignFile } from '@/types';

export type SortColumn = 'name' | 'type' | 'links' | 'sessions' | 'updatedAt' | 'createdAt';
export type ColumnSort = { column: SortColumn; descending: boolean };
type Row = Pick<CampaignFile, 'name' | 'type' | 'updatedAt' | 'createdAt' | '_count'>;

export const linkCount = (file: Pick<CampaignFile, '_count'>) => (file._count?.relationshipsFrom ?? 0) + (file._count?.relationshipsTo ?? 0);

const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });
const COMPARE: Record<SortColumn, (a: Row, b: Row) => number> = {
  name: (a, b) => byText(a.name, b.name),
  type: (a, b) => byText(FILE_TYPE_LABELS[a.type], FILE_TYPE_LABELS[b.type]),
  links: (a, b) => linkCount(a) - linkCount(b),
  sessions: (a, b) => (a._count?.sessionLinks ?? 0) - (b._count?.sessionLinks ?? 0),
  updatedAt: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
  createdAt: (a, b) => a.createdAt.localeCompare(b.createdAt)
};

/** Empates ficam sempre em ordem alfabética, qualquer que seja o sentido. */
export function sortFiles<T extends Row>(files: T[], { column, descending }: ColumnSort): T[] {
  return [...files].sort((a, b) => COMPARE[column](a, b) * (descending ? -1 : 1) || byText(a.name, b.name));
}
