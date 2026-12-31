import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse, apiValidationErrorResponse } from '@/lib/apiErrors';
import { playerModeService } from '@/services/playerModeService';

const schema = z.object({ fileIds: z.array(z.string().min(1)).min(1).max(2000), isVisible: z.boolean() });

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return apiValidationErrorResponse();
    return NextResponse.json(await playerModeService.setFilesVisibility(params.id, parsed.data.fileIds, parsed.data.isVisible));
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível alterar a visibilidade dos arquivos.');
  }
}
