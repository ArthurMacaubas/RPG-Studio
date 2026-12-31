import { describe, expect, it } from 'vitest';
import { describeAudit } from './auditText';

describe('registro da mesa', () => {
  it('conta o que aconteceu com nomes', () => {
    expect(describeAudit({ action: 'FILE_REVEALED', metadata: { names: 'Lia' } }, 'Diário')).toBe('Diário revelado para Lia');
    expect(describeAudit({ action: 'COMBAT_HP_CHANGED', metadata: { name: 'Lia', hitPointDelta: -6, isDefeated: false } })).toBe('Lia: 6 de dano');
    expect(describeAudit({ action: 'COMBAT_TURN_ADVANCED', metadata: { name: 'O Afogado', round: 2 } })).toBe('Turno: O Afogado, rodada 2');
    expect(describeAudit({ action: 'SCENE_FINISHED', metadata: { name: 'A maré', seconds: 1860 } })).toBe('Cena “A maré” encerrada em 31 min');
  });

  it('não quebra com registro antigo ou desconhecido', () => {
    expect(describeAudit({ action: 'COMBAT_STARTED', metadata: {} })).toBe('Combate iniciado');
    expect(describeAudit({ action: 'FILE_REVEALED', metadata: {} })).toBe('Arquivo revelado');
    expect(describeAudit({ action: 'QUALQUER', metadata: null as never })).toBe('Alteração na campanha');
  });
});
