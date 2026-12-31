const time = (date: Date) => date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** “hoje, 21:42”, “ontem, 23:02”, “12 dez” ou “12 dez 2025”. Usa o fuso de quem lê: só no navegador. */
export function shortDate(iso: string, now = new Date()) {
  const date = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return `hoje, ${time(date)}`;
  if (date.toDateString() === yesterday.toDateString()) return `ontem, ${time(date)}`;
  const day = `${date.getDate()} ${date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}
