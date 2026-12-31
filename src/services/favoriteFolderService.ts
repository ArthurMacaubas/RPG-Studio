import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { assertCampaignAccess, assertFileAccess, getCampaignAccess } from '@/lib/access';
import { fileRefSelect } from '@/lib/fileSelects';
import { DomainError } from '@/lib/apiErrors';

export interface CreateFavoriteFolderInput {
  campaignId: string;
  name: string;
  icon?: string;
  color?: string;
}

async function assertSameCampaign(folderId: string, fileId: string) {
  const [folder, file] = await Promise.all([
    prisma.favoriteFolder.findUnique({ where: { id: folderId }, select: { campaignId: true } }),
    prisma.campaignFile.findUnique({ where: { id: fileId }, select: { campaignId: true, isTrashed: true } })
  ]);
  if (!folder || !file) throw new DomainError('Pasta ou arquivo favorito não encontrado.', 404);
  if (file.isTrashed || folder.campaignId !== file.campaignId) throw new DomainError('Pasta e arquivo precisam pertencer à mesma campanha e estar disponíveis.');
  await assertCampaignAccess(folder.campaignId, { write: true });
}

async function placeFile(tx: Prisma.TransactionClient, folderId: string, fileId: string) {
  const last = await tx.favoriteEntry.findFirst({ where: { folderId }, orderBy: { order: 'desc' }, select: { order: true } });
  await tx.campaignFile.update({ where: { id: fileId }, data: { isFavorite: true }, select: { id: true } });
  return tx.favoriteEntry.upsert({
    where: { folderId_fileId: { folderId, fileId } },
    create: { folderId, fileId, order: (last?.order ?? -1) + 1 },
    update: {}
  });
}

export const favoriteFolderService = {
  async list(campaignId: string) {
    const access = await getCampaignAccess(campaignId);
    if (access.role !== 'OWNER') return [];
    return prisma.favoriteFolder.findMany({
      where: { campaignId },
      orderBy: { order: 'asc' },
      include: { entries: { where: { file: { isTrashed: false } }, include: { file: { select: fileRefSelect } }, orderBy: { order: 'asc' } } }
    });
  },

  async create(input: CreateFavoriteFolderInput) {
    await assertCampaignAccess(input.campaignId, { write: true });
    const last = await prisma.favoriteFolder.findFirst({
      where: { campaignId: input.campaignId },
      orderBy: { order: 'desc' }
    });
    return prisma.favoriteFolder.create({
      data: { ...input, order: (last?.order ?? -1) + 1 }
    });
  },

  async update(id: string, input: { name?: string; icon?: string; color?: string; isCollapsed?: boolean }) {
    const folder = await prisma.favoriteFolder.findUnique({ where: { id }, select: { campaignId: true } });
    if (!folder) throw new DomainError('Pasta favorita não encontrada.', 404);
    await assertCampaignAccess(folder.campaignId, { write: true });
    return prisma.favoriteFolder.update({ where: { id }, data: input });
  },

  async remove(id: string) {
    const folder = await prisma.favoriteFolder.findUnique({ where: { id }, select: { campaignId: true } });
    if (!folder) throw new DomainError('Pasta favorita não encontrada.', 404);
    await assertCampaignAccess(folder.campaignId, { write: true });
    return prisma.favoriteFolder.delete({ where: { id } });
  },

  async reorder(folderIds: string[]) {
    const folders = await prisma.favoriteFolder.findMany({ where: { id: { in: folderIds } }, select: { id: true, campaignId: true } });
    if (folders.length !== new Set(folderIds).size) throw new DomainError('Uma ou mais pastas favoritas não foram encontradas.', 404);
    const campaignIds = new Set(folders.map((folder) => folder.campaignId));
    if (campaignIds.size !== 1) throw new DomainError('As pastas precisam pertencer à mesma campanha.', 422);
    await assertCampaignAccess(folders[0]!.campaignId, { write: true });
    return prisma.$transaction(
      folderIds.map((id, order) => prisma.favoriteFolder.update({ where: { id }, data: { order } }))
    );
  },

  async addFile(folderId: string, fileId: string) {
    await assertSameCampaign(folderId, fileId);
    return prisma.$transaction((tx) => placeFile(tx, folderId, fileId));
  },

  /** Arrastar de uma pasta para outra. Se algo falhar, o arquivo continua na pasta de origem. */
  async moveFile(fileId: string, fromFolderId: string, toFolderId: string) {
    await assertFileAccess(fileId, { write: true });
    await assertSameCampaign(toFolderId, fileId);
    return prisma.$transaction(async (tx) => {
      await tx.favoriteEntry.deleteMany({ where: { folderId: fromFolderId, fileId } });
      return placeFile(tx, toFolderId, fileId);
    });
  },

  async removeFile(folderId: string, fileId: string) {
    await assertFileAccess(fileId, { write: true });
    await prisma.favoriteEntry.deleteMany({ where: { folderId, fileId } });
    const remaining = await prisma.favoriteEntry.count({ where: { fileId } });
    if (remaining === 0) {
      await prisma.campaignFile.update({ where: { id: fileId }, data: { isFavorite: false } });
    }
  },

  async reorderEntries(folderId: string, fileIdsInOrder: string[]) {
    const folder = await prisma.favoriteFolder.findUnique({ where: { id: folderId }, select: { campaignId: true } });
    if (!folder) throw new DomainError('Pasta favorita não encontrada.', 404);
    await assertCampaignAccess(folder.campaignId, { write: true });
    return prisma.$transaction(
      fileIdsInOrder.map((fileId, order) =>
        prisma.favoriteEntry.update({
          where: { folderId_fileId: { folderId, fileId } },
          data: { order }
        })
      )
    );
  }
};
