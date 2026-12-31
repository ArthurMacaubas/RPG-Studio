const BASE = 'http://interno.invalid';

/** Só aceita caminhos do próprio site, para o login não redirecionar a endereços externos. */
export function safeNextPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, BASE);
    return url.origin === BASE ? `${url.pathname}${url.search}` : '/';
  } catch {
    return '/';
  }
}

export function withNext(href: string, next: string) {
  return next === '/' ? href : `${href}?next=${encodeURIComponent(next)}`;
}
