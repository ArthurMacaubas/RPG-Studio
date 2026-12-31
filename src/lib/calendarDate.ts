/**
 * Datas sem horário (linha do tempo) são gravadas à meia-noite UTC. Mostrá-las no
 * fuso de quem lê voltaria um dia no Brasil, então o dia é sempre lido em UTC.
 */
export function formatCalendarDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Valor para `<input type="date">`; sem data gravada, o dia de hoje no fuso de quem usa. */
export function calendarDateInput(iso?: string, now = new Date()) {
  if (iso) return new Date(iso).toISOString().slice(0, 10);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
