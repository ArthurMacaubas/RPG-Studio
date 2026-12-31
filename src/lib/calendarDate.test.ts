import { afterEach, describe, expect, it } from 'vitest';
import { calendarDateInput, formatCalendarDate } from './calendarDate';

describe('datas da linha do tempo no fuso do Brasil', () => {
  const original = process.env.TZ;
  afterEach(() => { process.env.TZ = original; });

  it('mostra o dia gravado, sem voltar um dia', () => {
    process.env.TZ = 'America/Sao_Paulo';
    expect(formatCalendarDate('2026-01-02T00:00:00.000Z')).toBe('02 de janeiro de 2026');
    expect(calendarDateInput('2026-01-02T00:00:00.000Z')).toBe('2026-01-02');
  });

  it('sugere o dia local à noite, não o dia seguinte', () => {
    process.env.TZ = 'America/Sao_Paulo';
    expect(calendarDateInput(undefined, new Date('2026-01-03T01:00:00.000Z'))).toBe('2026-01-02');
  });
});
