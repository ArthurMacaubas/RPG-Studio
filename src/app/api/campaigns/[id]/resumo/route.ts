import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/apiErrors';
import { campaignShellService } from '@/services/campaignShellService';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    return NextResponse.json(await campaignShellService.counts(params.id));
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível contar o conteúdo da campanha.');
  }
}
