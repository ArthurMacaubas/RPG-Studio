import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse } from '@/lib/apiErrors';
import { combatService } from '@/services/combatService';
import { rollService } from '@/services/rollService';
import { tableService } from '@/services/tableService';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ROLL'), expression: z.string().min(1).max(80), label: z.string().max(120).optional(), secret: z.boolean().optional() }),
  z.object({ action: z.literal('REST'), kind: z.enum(['short', 'long']) }),
  z.object({ action: z.literal('HP'), fileId: z.string().min(1).max(64), delta: z.number().int().min(-100000).max(100000) }),
  z.object({ action: z.literal('INITIATIVE') }),
  z.object({ action: z.literal('PASS_TURN') })
]);

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const wantsParty = new URL(request.url).searchParams.get('ver') === 'grupo';
    return NextResponse.json(wantsParty ? await tableService.party(params.id) : await tableService.pulse(params.id));
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível atualizar a mesa.');
  }
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Ação de mesa inválida.' }, { status: 400 });
    const input = parsed.data;
    if (input.action === 'ROLL') return NextResponse.json(await rollService.roll(params.id, input), { status: 201 });
    if (input.action === 'REST') return NextResponse.json({ count: await tableService.rest(params.id, input.kind) });
    if (input.action === 'HP') await tableService.changeHitPoints(params.id, input.fileId, input.delta);
    if (input.action === 'INITIATIVE') return NextResponse.json(await combatService.rollOwnInitiative(params.id), { status: 201 });
    if (input.action === 'PASS_TURN') await combatService.passOwnTurn(params.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível concluir a ação.');
  }
}
