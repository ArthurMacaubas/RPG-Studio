import { describe, expect, it } from 'vitest';
import { shortDate } from './shortDate';

const now = new Date(2026, 0, 1, 10, 0);
const at = (...parts: [number, number, number, number, number]) => shortDate(new Date(...parts).toISOString(), now);

describe('shortDate', () => {
  it('fala como gente nas datas próximas, inclusive na virada do ano', () => {
    expect(at(2026, 0, 1, 9, 5)).toBe('hoje, 09:05');
    expect(at(2025, 11, 31, 23, 2)).toBe('ontem, 23:02');
    expect(at(2025, 11, 12, 8, 0)).toBe('12 dez 2025');
    expect(shortDate(new Date(2026, 4, 3).toISOString(), new Date(2026, 6, 1))).toBe('3 mai');
  });
});
