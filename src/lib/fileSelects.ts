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

/** Listagens: o que um cartão mostra. Texto e ficha completos ficam para quem os usa. */
export const fileSummarySelect = {
  ...fileRefSelect,
  description: true,
  isFavorite: true,
  restrictToGrants: true,
  trashedAt: true,
  createdAt: true,
  updatedAt: true,
  tags: { include: { tag: true } }
} satisfies Prisma.CampaignFileSelect;
