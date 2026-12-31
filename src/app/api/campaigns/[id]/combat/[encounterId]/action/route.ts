import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse } from '@/lib/apiErrors';
import { combatService } from '@/services/combatService';

const schema = z.object({ action: z.enum(['START', 'ADVANCE', 'BACK', 'END', 'ROLL']) });

const RUN = {
  START: combatService.start,
  ADVANCE: combatService.advance,
  BACK: combatService.goBack,
  END: combatService.end,
  ROLL: combatService.rollMissing
};

export async function POST(request: Request, { params }: { params: { id: string; encounterId: string } }) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Ação de combate inválida.' }, { status: 400 });
    const result = await RUN[parsed.data.action](params.id, params.encounterId);
    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível executar a ação de combate.');
  }
}
