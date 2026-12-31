/** Quem vê o arquivo: todos (inclusive pelo link público) ou só os jogadores da lista. */
export type FileAudience = 'ALL' | string[];

type AccessSource = {
  isArchived?: boolean;
  isTrashed?: boolean;
  restrictToGrants: boolean;
  playerVisibility?: { isVisible: boolean } | null;
  grants?: { userId: string; canView: boolean }[];
};

/** As mesmas regras de `publishedFileWhere`, lidas de um arquivo já carregado pelo Mestre. */
export function audienceOf(file: AccessSource): FileAudience {
  if (!file.playerVisibility?.isVisible || file.isArchived || file.isTrashed) return [];
  return file.restrictToGrants ? (file.grants ?? []).filter((grant) => grant.canView).map((grant) => grant.userId) : 'ALL';
}

export const canSee = (audience: FileAudience, userId: string) => audience === 'ALL' || audience.includes(userId);

/** Liga ou desliga um jogador. Com todos marcados o arquivo volta a ser de todos. */
export function toggleAudience(audience: FileAudience, userId: string, memberIds: string[]): FileAudience {
  const next = memberIds.filter((id) => (id === userId) !== canSee(audience, id));
  return next.length === memberIds.length ? 'ALL' : next;
}

export function audienceLabel(audience: FileAudience) {
  if (audience === 'ALL') return 'todos veem';
  return audience.length === 0 ? 'só o mestre' : `${audience.length} ${audience.length === 1 ? 'jogador vê' : 'jogadores veem'}`;
}
