import type { Prisma } from '@prisma/client';

/** O mínimo para mostrar um arquivo citado em outro lugar (favorito, relacionamento). */
export const fileRefSelect = {
  id: true,
  campaignId: true,
  name: true,
  type: true,
  isArchived: true,
  isTrashed: true
} satisfies Prisma.CampaignFileSelect;

/** Listagens: tudo menos o texto completo, que só a página do arquivo usa. */
export const fileSummarySelect = {
  ...fileRefSelect,
  description: true,
  data: true,
  isFavorite: true,
  restrictToGrants: true,
  trashedAt: true,
  createdAt: true,
  updatedAt: true,
  tags: { include: { tag: true } }
} satisfies Prisma.CampaignFileSelect;
