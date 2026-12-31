import { describe, expect, it } from 'vitest';
import { elapsedSeconds, parseTimer } from './useTableTimer';

describe('tempo de mesa', () => {
  it('soma o que já passou com o tempo desde o início', () => {
    expect(elapsedSeconds({ elapsed: 60, startedAt: 10_000 }, 25_500)).toBe(75);
    expect(elapsedSeconds({ elapsed: 60, startedAt: null }, 25_500)).toBe(60);
    expect(elapsedSeconds({ elapsed: 60, startedAt: 30_000 }, 25_500)).toBe(60);
  });

  it('ignora valores guardados que não entende', () => {
    expect(parseTimer('{"elapsed":12,"startedAt":5}')).toEqual({ elapsed: 12, startedAt: 5 });
    for (const raw of [null, '', 'x', 'null', '{"elapsed":"12"}', '{"elapsed":-1}']) expect(parseTimer(raw)).toEqual({ elapsed: 0, startedAt: null });
  });
});
