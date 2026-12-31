import { describe, expect, it } from 'vitest';
import { sortFiles } from './fileSort';

const file = (name: string, links = 0, updatedAt = '2026-01-01') => ({ name, type: 'NPC' as const, updatedAt, createdAt: updatedAt, _count: { relationshipsFrom: links, relationshipsTo: 0, sessionLinks: 0 } });
const names = (files: { name: string }[]) => files.map(({ name }) => name);

describe('sortFiles', () => {
  it('ordena por coluna e desempata pelo nome nos dois sentidos', () => {
    const files = [file('Zé', 2), file('Ágata', 2), file('Bruno', 5)];
    expect(names(sortFiles(files, { column: 'links', descending: true }))).toEqual(['Bruno', 'Ágata', 'Zé']);
    expect(names(sortFiles(files, { column: 'links', descending: false }))).toEqual(['Ágata', 'Zé', 'Bruno']);
    expect(names(sortFiles(files, { column: 'name', descending: false }))).toEqual(['Ágata', 'Bruno', 'Zé']);
    expect(names(files)).toEqual(['Zé', 'Ágata', 'Bruno']);
  });
  it('lê números como números', () => {
    expect(names(sortFiles([file('Sala 10'), file('Sala 2')], { column: 'name', descending: false }))).toEqual(['Sala 2', 'Sala 10']);
  });
});
