import { describe, expect, it } from 'vitest';
import { parseSections, publicText, toggleSecretSection } from './textSections';

const text = 'Abertura.\n\n## O que percebem\nA luz hesita.\n\n## O que é verdade [só o mestre]\nA lente procura.\n### Detalhe [SO O MESTRE]\nEla sabe.\n## Saída\nFim.';

describe('seções do texto', () => {
  it('separa abertura e títulos, com a marca de segredo fora do título', () => {
    expect(parseSections(text).map(({ title, secret }) => [title, secret])).toEqual([[null, false], ['O que percebem', false], ['O que é verdade', true], ['Detalhe', true], ['Saída', false]]);
    expect(parseSections('Texto comum\n#hashtag')).toHaveLength(1);
    expect(parseSections(null)).toEqual([]);
  });

  it('entrega ao jogador só as seções abertas', () => {
    expect(publicText(text)).toBe('Abertura.\n\n## O que percebem\nA luz hesita.\n\n## Saída\nFim.');
    expect(publicText('## Tudo [só o mestre]\nsegredo')).toBe('');
    expect(publicText('Sem títulos')).toBe('Sem títulos');
    expect(publicText(null)).toBeNull();
  });

  it('esconde também com quebra de linha do Windows e acento decomposto', () => {
    expect(publicText('## A [só o mestre]\r\nsegredo\r\n## B\r\nvisível')).toBe('## B\nvisível');
    expect(publicText(`## A ${'[só o mestre]'.normalize('NFD')}\nsegredo`)).toBe('');
  });

  it('alterna a marca sem tocar no resto', () => {
    const line = parseSections(text)[1]!.line;
    const secret = toggleSecretSection(text, line);
    expect(parseSections(secret)[1]).toMatchObject({ title: 'O que percebem', secret: true });
    expect(toggleSecretSection(secret, line)).toBe(text);
    expect(toggleSecretSection(text, 0)).toBe(text);
  });
});
