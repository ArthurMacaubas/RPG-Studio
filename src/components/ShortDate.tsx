'use client';

import { useEffect, useState } from 'react';
import { shortDate } from '@/lib/shortDate';

export function ShortDate({ iso }: { iso: string }) {
  const [text, setText] = useState('');
  useEffect(() => setText(shortDate(iso)), [iso]);
  return <time dateTime={iso}>{text || '\u00a0'}</time>;
}
