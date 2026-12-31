import { CombatParticipantKind } from '@prisma/client';
import { z } from 'zod';

export const combatParticipantSchema = z.object({
  sourceFileId: z.string().cuid().optional(),
  name: z.string().trim().max(120).default(''),
  kind: z.nativeEnum(CombatParticipantKind),
  initiative: z.number().int().min(-100).max(1000),
  initiativeBonus: z.number().int().min(-100).max(100).optional(),
  currentHp: z.number().int().min(0).max(100000).nullable().optional(),
  maxHp: z.number().int().min(0).max(100000).nullable().optional(),
  conditions: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
  isVisibleToPlayers: z.boolean().optional()
});
