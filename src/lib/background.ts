type VercelRequestContext = { get?: () => { waitUntil?: (promise: Promise<unknown>) => void } | undefined };

/**
 * Em ambiente serverless a função pode ser congelada assim que a resposta sai.
 * Avisa a plataforma para esperar trabalhos que não bloqueiam a resposta, como a auditoria.
 */
export function keepAlive<T>(work: Promise<T>): Promise<T> {
  const context = (globalThis as Record<symbol, unknown>)[Symbol.for('@vercel/request-context')] as VercelRequestContext | undefined;
  context?.get?.()?.waitUntil?.(work.catch(() => undefined));
  return work;
}
