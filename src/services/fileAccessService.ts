import { prisma } from '@/lib/prisma';
import { assertFileAccess, getCampaignAccess } from '@/lib/access';
import { DomainError } from '@/lib/apiErrors';
import { audienceOf, type FileAudience } from '@/lib/fileAccess';
import { recordAudit } from '@/services/auditService';

export const fileAccessService = {
  async get(fileId: string): Promise<{ audience: FileAudience }> {
    await assertFileAccess(fileId, { write: true });
    const file = await prisma.campaignFile.findUniqueOrThrow({
      where: { id: fileId },
      select: { restrictToGrants: true, playerVisibility: { select: { isVisible: true } }, grants: { select: { userId: true, canView: true } } }
    });
    return { audience: audienceOf(file) };
  },

  /** Publicação e permissões por jogador mudam juntas: metade da troca mostraria o arquivo a quem não devia. */
  async update(fileId: string, audience: FileAudience) {
    const file = await assertFileAccess(fileId, { write: true });
    const access = await getCampaignAccess(file.campaignId, { write: true });
    const members = await prisma.campaignMember.findMany({ where: { campaignId: file.campaignId, role: 'PLAYER' }, select: { userId: true, user: { select: { name: true } } } });
    const chosen = audience === 'ALL' ? [] : [...new Set(audience)];
    if (chosen.some((userId) => !members.some((member) => member.userId === userId))) throw new DomainError('Todos os jogadores precisam pertencer à campanha.', 422);
    const isVisible = audience === 'ALL' || chosen.length > 0;

    await prisma.$transaction(async (tx) => {
      await tx.playerVisibility.upsert({ where: { fileId }, update: { isVisible }, create: { fileId, isVisible } });
      if (audience === 'ALL') {
        await tx.campaignFile.update({ where: { id: fileId }, data: { restrictToGrants: false } });
        return;
      }
      await tx.campaignFile.update({ where: { id: fileId }, data: { restrictToGrants: true } });
      await tx.campaignFileGrant.updateMany({ where: { fileId, userId: { notIn: chosen } }, data: { canView: false } });
      for (const userId of chosen) {
        await tx.campaignFileGrant.upsert({ where: { fileId_userId: { fileId, userId } }, update: { canView: true }, create: { fileId, userId, canView: true } });
      }
    });
    const names = audience === 'ALL' ? 'todos' : members.filter((member) => chosen.includes(member.userId)).map((member) => member.user.name).join(', ');
    void recordAudit({ campaignId: file.campaignId, actorId: access.user.id, action: isVisible ? 'FILE_REVEALED' : 'FILE_UNPUBLISHED', entityType: 'CampaignFile', entityId: fileId, metadata: { audience, names } }).catch(() => undefined);
    return { audience: audience === 'ALL' ? audience : chosen };
  }
};
