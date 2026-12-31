import { describe, expect, it } from 'vitest';
import { audienceOf, canSee, toggleAudience } from './fileAccess';

const file = (over: object = {}) => ({ restrictToGrants: false, playerVisibility: { isVisible: true }, grants: [], ...over });

describe('acesso ao arquivo', () => {
  it('só fala em todos quando está publicado e sem restrição', () => {
    expect(audienceOf(file())).toBe('ALL');
    expect(audienceOf(file({ playerVisibility: null }))).toEqual([]);
    expect(audienceOf(file({ isArchived: true }))).toEqual([]);
    expect(audienceOf(file({ restrictToGrants: true, grants: [{ userId: 'a', canView: true }, { userId: 'b', canView: false }] }))).toEqual(['a']);
    // Liberado para alguém, mas ainda não publicado: ninguém vê.
    expect(audienceOf(file({ playerVisibility: { isVisible: false }, restrictToGrants: true, grants: [{ userId: 'a', canView: true }] }))).toEqual([]);
  });

  it('liga e desliga um jogador por vez', () => {
    const members = ['a', 'b'];
    expect(toggleAudience([], 'a', members)).toEqual(['a']);
    expect(toggleAudience(['a'], 'b', members)).toBe('ALL');
    expect(toggleAudience('ALL', 'a', members)).toEqual(['b']);
    expect(toggleAudience(['b'], 'b', members)).toEqual([]);
    expect(canSee('ALL', 'x')).toBe(true);
  });
});
