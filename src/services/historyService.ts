import { prisma } from '@/lib/prisma';
import type { HistoryAction } from '@/types';

const EDIT_WINDOW_MS = 10 * 60 * 1000;

// Every mutating fileService action calls this so the file's timeline
// (Criado, Editado, Arquivado, ...) stays complete without each caller
// having to remember to log it.
export function logHistory(fileId: string, action: HistoryAction, summary?: string, authorId?: string) {
  return prisma.fileHistoryEntry.create({
    data: { fileId, action, summary, authorId }
  });
}

/**
 * O salvamento automático grava a cada pausa na digitação. Edições seguidas da
 * mesma pessoa viram um único registro. Devolve true quando um novo foi criado.
 */
export async function logEdit(fileId: string, summary?: string, authorId?: string) {
  const latest = await prisma.fileHistoryEntry.findFirst({ where: { fileId }, orderBy: { createdAt: 'desc' } });
  const continuesLatest = latest?.action === 'edited'
    && latest.summary === (summary ?? null)
    && latest.authorId === (authorId ?? null)
    && latest.createdAt.getTime() > Date.now() - EDIT_WINDOW_MS;
  if (continuesLatest) {
    await prisma.fileHistoryEntry.update({ where: { id: latest.id }, data: { createdAt: new Date() } });
    return false;
  }
  await logHistory(fileId, 'edited', summary, authorId);
  return true;
}
