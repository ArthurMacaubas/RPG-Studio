import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hitPointsOf } from '@/lib/sheetRules';
import { DomainError } from '@/lib/apiErrors';
import type { SheetData } from '@/types';

type Tx = Prisma.TransactionClient;
const MAX_SHEET_BYTES = 400_000;

export const sheetData = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as SheetData & Record<string, unknown>;

export async function lockSheet(tx: Tx, fileId: string) {
  const [file] = await tx.$queryRaw<{ type: string; data: unknown }[]>`SELECT "type"::text, "data" FROM "CampaignFile" WHERE "id" = ${fileId} FOR UPDATE`;
  return file ? { type: file.type, data: sheetData(file.data) } : null;
}

/**
 * Muda só as partes enviadas da ficha: o Mestre tirando vida e o jogador
 * escrevendo uma nota ao mesmo tempo não apagam um ao outro. `null` remove a parte.
 * Vida e máximo valem também no combate em andamento.
 */
export function changeSheet(fileId: string, change: (data: SheetData) => Record<string, unknown>, extra: (data: SheetData) => Prisma.CampaignFileUpdateInput = () => ({})) {
  return prisma.$transaction(async (tx) => {
    // Mesma ordem de trava do combate: primeiro o encontro, depois a ficha.
    await tx.$queryRaw`SELECT "id" FROM "CombatEncounter" WHERE "status" = 'IN_PROGRESS' AND "id" IN (SELECT "encounterId" FROM "CombatParticipant" WHERE "sourceFileId" = ${fileId}) ORDER BY "id" FOR UPDATE`;
    const file = await lockSheet(tx, fileId);
    if (!file) throw new DomainError('Ficha não encontrada.', 404);
    const patch = change(file.data);
    const next = Object.fromEntries(Object.entries({ ...file.data, ...patch }).filter(([, value]) => value !== null && value !== undefined));
    if (JSON.stringify(next).length > MAX_SHEET_BYTES) throw new DomainError('A ficha ficou grande demais. Diminua as anotações.', 413);
    const updated = await tx.campaignFile.update({ where: { id: fileId }, data: { ...extra(next), data: next as Prisma.InputJsonValue } });
    if (file.type === 'CHARACTER' && 'vitals' in patch) {
      const { current, max } = hitPointsOf(next);
      await tx.combatParticipant.updateMany({
        where: { sourceFileId: fileId, encounter: { status: 'IN_PROGRESS' } },
        data: { currentHp: current, maxHp: max, ...(current ? { isDefeated: false } : {}) }
      });
    }
    return updated;
  });
}
