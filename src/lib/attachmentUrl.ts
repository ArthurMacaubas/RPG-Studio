const INLINE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif']);

export type StoredAttachment = { id: string; url: string; mimeType: string | null };

function dataUrlType(url: string) {
  return /^data:([^;,]*)/i.exec(url)?.[1]?.toLowerCase() || 'application/octet-stream';
}

export function isSafeExternalUrl(value: string) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * Troca o conteúdo embutido no banco por um endereço próprio e descarta
 * esquemas que executariam código ao clicar (javascript: e afins).
 */
export function presentAttachment<T extends StoredAttachment>(attachment: T): T {
  if (/^data:/i.test(attachment.url)) {
    return { ...attachment, url: `/api/attachments/${attachment.id}`, mimeType: attachment.mimeType ?? dataUrlType(attachment.url) };
  }
  return isSafeExternalUrl(attachment.url) ? attachment : { ...attachment, url: '#' };
}

export function decodeDataUrl(url: string) {
  const match = /^data:([^,]*),([\s\S]*)$/i.exec(url);
  if (!match) return null;
  const isBase64 = /;base64$/i.test(match[1] ?? '');
  const type = dataUrlType(url);
  try {
    const body = isBase64 ? Buffer.from(match[2] ?? '', 'base64') : Buffer.from(decodeURIComponent(match[2] ?? ''), 'utf8');
    // SVG e demais formatos podem conter script: são sempre baixados, nunca abertos no nosso domínio.
    const isInline = INLINE_IMAGE_TYPES.has(type);
    return { body, type: isInline || type === 'image/svg+xml' ? type : 'application/octet-stream', isInline };
  } catch {
    return null;
  }
}
