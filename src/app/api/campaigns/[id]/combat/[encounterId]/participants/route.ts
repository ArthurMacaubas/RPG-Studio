import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse } from '@/lib/apiErrors';
import { combatParticipantSchema } from '@/lib/combatSchemas';
import { combatService } from '@/services/combatService';

const schema = z.object({ participants: z.array(combatParticipantSchema).min(1).max(40) });

export async function POST(request: Request, { params }: { params: { id: string; encounterId: string } }) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Revise os dados dos participantes.' }, { status: 400 });
    return NextResponse.json(await combatService.addParticipants(params.id, params.encounterId, parsed.data.participants), { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível incluir os participantes.');
  }
}
