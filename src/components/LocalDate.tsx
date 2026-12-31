'use client';

import { useEffect, useState } from 'react';

/** Data e hora no fuso de quem lê; o servidor não sabe qual é, então só aparece no navegador. */
export function LocalDate({ iso }: { iso: string }) {
  const [text, setText] = useState('');
  useEffect(() => setText(new Date(iso).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })), [iso]);
  return <time dateTime={iso}>{text || '\u00a0'}</time>;
}
