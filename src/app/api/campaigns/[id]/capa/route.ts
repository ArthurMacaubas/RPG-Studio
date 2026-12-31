import { apiErrorResponse } from '@/lib/apiErrors';
import { campaignCoverService } from '@/services/campaignCoverService';

export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const { body, type } = await campaignCoverService.read(params.id);
    // O endereço leva a versão da imagem: trocar a capa troca o endereço.
    return new Response(new Uint8Array(body), { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=604800' } });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível abrir a capa.');
  }
}
