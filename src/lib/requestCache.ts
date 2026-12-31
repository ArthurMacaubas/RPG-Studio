import * as React from 'react';

type CacheFn = <Args extends unknown[], Result>(fn: (...args: Args) => Result) => (...args: Args) => Result;

/**
 * Evita repetir a mesma consulta dentro de uma única renderização no servidor.
 * Fora dela (rotas de API, testes) a função roda normalmente, sem guardar nada.
 */
const reactCache = (React as unknown as Record<string, unknown>)['cache'] as CacheFn | undefined;

export const oncePerRequest: CacheFn = reactCache ?? ((fn) => fn);
