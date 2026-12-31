import { apiErrorResponse } from '@/lib/apiErrors';
import { attachmentService } from '@/services/attachmentService';

export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const { body, type, isInline, label } = await attachmentService.read(params.id);
    return new Response(new Uint8Array(body), {
      headers: {
        'Content-Type': type,
        'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(label ?? 'anexo')}`,
        'Cache-Control': 'private, max-age=3600'
      }
    });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível abrir o anexo.');
  }
}
