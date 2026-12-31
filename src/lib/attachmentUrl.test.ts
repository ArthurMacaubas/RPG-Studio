import { describe, expect, it } from 'vitest';
import { decodeDataUrl, isSafeExternalUrl, presentAttachment } from './attachmentUrl';

const base = { id: 'a1', mimeType: null };

describe('attachmentUrl', () => {
  it('troca a imagem embutida por um endereço próprio e mantém o tipo', () => {
    expect(presentAttachment({ ...base, url: 'data:image/png;base64,AAAA' })).toEqual({ id: 'a1', mimeType: 'image/png', url: '/api/attachments/a1' });
  });

  it('mantém links http e neutraliza esquemas que executam código', () => {
    expect(presentAttachment({ ...base, url: 'https://example.com/a.png' }).url).toBe('https://example.com/a.png');
    expect(presentAttachment({ ...base, url: 'javascript:alert(1)' }).url).toBe('#');
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
  });

  it('abre só imagens comuns na tela; SVG e HTML são baixados', () => {
    expect(decodeDataUrl('data:image/png;base64,aGk=')).toMatchObject({ type: 'image/png', isInline: true, body: Buffer.from('hi') });
    expect(decodeDataUrl('data:image/svg+xml;base64,aGk=')).toMatchObject({ type: 'image/svg+xml', isInline: false });
    expect(decodeDataUrl('data:text/html,%3Cscript%3E')).toMatchObject({ type: 'application/octet-stream', isInline: false });
    expect(decodeDataUrl('https://example.com')).toBeNull();
  });
});
