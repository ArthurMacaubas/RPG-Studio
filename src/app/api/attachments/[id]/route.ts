import { apiErrorResponse } from '@/lib/apiErrors';
import { attachmentService } from '@/services/attachmentService';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    // O conteúdo de um anexo nunca muda, então o id identifica a cópia do navegador.
    // `no-cache` faz o acesso ser conferido a cada uso: ocultar um arquivo vale na hora.
    const caching = { ETag: `"${params.id}"`, 'Cache-Control': 'private, no-cache' };
    const attachment = await attachmentService.read(params.id, request.headers.get('if-none-match')?.includes(caching.ETag));
    if (!attachment) return new Response(null, { status: 304, headers: caching });
    const { body, type, isInline, label } = attachment;
    return new Response(new Uint8Array(body), {
      headers: {
        'Content-Type': type,
        'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(label ?? 'anexo')}`,
        ...caching
      }
    });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível abrir o anexo.');
  }
}
