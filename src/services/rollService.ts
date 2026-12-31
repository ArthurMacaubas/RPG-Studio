import { randomInt } from 'crypto';
import type { Prisma } from '@prisma/client';
import { getCampaignAccess } from '@/lib/access';
import { DomainError } from '@/lib/apiErrors';
import { rollDice } from '@/lib/dice';
import { prisma } from '@/lib/prisma';
import type { TableRoll } from '@/types';

const ROLLS = 30;
const ROLL_ACTION = 'DICE_ROLLED';

type RollRow = { id: string; createdAt: Date; actorId: string | null; metadata: Prisma.JsonValue; actor: { name: string } | null };
type RollMeta = Pick<TableRoll, 'label' | 'expression' | 'dice' | 'modifier' | 'total' | 'natural' | 'secret'>;

function present(row: RollRow, ownerId: string): TableRoll {
  const { label, expression, dice, modifier, total, natural, secret } = row.metadata as unknown as RollMeta;
  return { id: row.id, createdAt: row.createdAt.toISOString(), by: row.actorId === ownerId ? 'Mestre' : row.actor?.name ?? 'Alguém', byId: row.actorId, label, expression, dice, modifier, total, natural, secret };
}

const actor = { actor: { select: { name: true } } };

/** Rolagens da mesa. Ficam no registro da campanha, então não precisam de tabela própria. */
export const rollService = {
  /** O sorteio é do servidor: o resultado que o Mestre vê é o que saiu. */
  async roll(campaignId: string, input: { expression: string; label?: string; secret?: boolean }) {
    const access = await getCampaignAccess(campaignId);
    const result = rollDice(input.expression, (sides) => randomInt(1, sides + 1));
    if (!result) throw new DomainError('Não entendi esses dados. Escreva como 2d6+3.', 422);
    const metadata = { ...result, label: input.label?.trim() || null, secret: input.secret ?? false };
    const row = await prisma.auditEvent.create({ data: { campaignId, actorId: access.user.id, action: ROLL_ACTION, entityType: 'Campaign', entityId: campaignId, metadata }, include: actor });
    return present(row, access.campaign.ownerId);
  },

  /** O Mestre vê tudo; o jogador, as abertas e as próprias. */
  async list(campaignId: string, ownerId: string, userId: string) {
    const rows = await prisma.auditEvent.findMany({
      where: { campaignId, action: ROLL_ACTION, ...(userId === ownerId ? {} : { OR: [{ actorId: userId }, { metadata: { path: ['secret'], equals: false } }] }) },
      orderBy: { createdAt: 'desc' },
      take: ROLLS,
      include: actor
    });
    return rows.map((row) => present(row, ownerId));
  }
};
