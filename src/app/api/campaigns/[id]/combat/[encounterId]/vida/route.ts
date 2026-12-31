import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse } from '@/lib/apiErrors';
import { combatService } from '@/services/combatService';

const participantId = z.string().min(1).max(64);
const points = z.number().int().min(-100000).max(100000);
const unique = (items: { participantId: string }[]) => new Set(items.map((item) => item.participantId)).size === items.length;
const schema = z.union([
  z.object({ changes: z.array(z.object({ participantId, hitPointDelta: points })).min(1).max(40).refine(unique) }),
  z.object({ restore: z.array(z.object({ participantId, currentHp: points.min(0), temp: points.min(0), isDefeated: z.boolean() })).min(1).max(40).refine(unique) })
]);

/** Dano e cura, em um ou em vários alvos; `restore` desfaz o último golpe. */
export async function POST(request: Request, { params }: { params: { id: string; encounterId: string } }) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Mudança de vida inválida.' }, { status: 400 });
    return NextResponse.json('changes' in parsed.data
      ? await combatService.changeHitPoints(params.id, params.encounterId, parsed.data.changes)
      : await combatService.restoreHitPoints(params.id, params.encounterId, parsed.data.restore));
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível mudar a vida.');
  }
}
