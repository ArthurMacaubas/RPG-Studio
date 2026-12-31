import { describe, expect, it } from 'vitest';
import { parseBlocks, parseSpans } from './richText';

describe('texto da ficha', () => {
  it('reconhece parágrafo, lista e tabela sem perder o resto', () => {
    expect(parseBlocks('Um\ndois\n\n- a\n- b\n\n1. x\n\n| Andar | DT |\n|---|---|\n| Topo | 25 |\n| Térreo |\nfim')).toEqual([
      { kind: 'text', text: 'Um\ndois' },
      { kind: 'list', ordered: false, items: ['a', 'b'] },
      { kind: 'list', ordered: true, items: ['x'] },
      { kind: 'table', head: ['Andar', 'DT'], rows: [['Topo', '25'], ['Térreo', '']] },
      { kind: 'text', text: 'fim' }
    ]);
    expect(parseBlocks('| isto não é tabela |')).toEqual([{ kind: 'text', text: '| isto não é tabela |' }]);
    expect(parseBlocks('')).toEqual([]);
  });

  it('liga o nome inteiro dos arquivos, do mais longo para o mais curto', () => {
    const files = [{ id: '1', name: 'Helena' }, { id: '2', name: 'Helena Duarte' }, { id: '3', name: 'C++ (cifra)' }];
    expect(parseSpans('**Helena Duarte** viu Helena e Helenas com C++ (cifra).', files).map(({ text, bold, fileId }) => [text, Boolean(bold), fileId])).toEqual([
      ['Helena Duarte', true, '2'], [' viu ', false, undefined], ['Helena', false, '1'], [' e Helenas com ', false, undefined], ['C++ (cifra)', false, '3'], ['.', false, undefined]
    ]);
    expect(parseSpans('sem nada')).toEqual([{ text: 'sem nada' }]);
  });
});
