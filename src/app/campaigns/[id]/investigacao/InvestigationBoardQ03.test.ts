import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const editor = ['InvestigationBoardEditor.tsx', 'BoardConnections.tsx', 'OfficialRelationshipPanel.tsx', 'officialRelationship.ts']
  .map((name) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'))
  .join('\n');
const edgePanel = readFileSync(new URL('./BoardEdgePanel.tsx', import.meta.url), 'utf8');
const playerBoard = readFileSync(new URL('../../../../components/PlayerInvestigationBoard.tsx', import.meta.url), 'utf8');
const relationshipService = readFileSync(new URL('../../../../services/relationshipService.ts', import.meta.url), 'utf8');

describe('Q03 — overlay readonly do grafo oficial', () => {
  it('desenha somente relações filtradas pelo contrato oficial e usa direção/tipo próprios', () => {
    expect(editor).toContain('relationshipsApi.graph(campaignId)');
    expect(editor).toContain('filterOfficialRelationships(officialRelationships, visibleNodeFileIds, filters)');
    expect(editor).toContain('officialRelationshipGeometry(relationship.sourceId, relationship.targetId)');
    expect(editor).toContain('relationship.type.directional ? \'→\' : \'↔\'');
    expect(editor).toContain('markerEnd={relationship.type.directional ? \'url(#official-arrow)\' : undefined}');
    expect(editor).toContain('strokeDasharray="8 5"');
    expect(editor).not.toContain('filteredOfficialRelationships.map((edge)');
  });

  it('mantém a relação oficial readonly e não cria, edita ou remove dados ao selecionar', () => {
    expect(editor).toContain('Para editar esta relação, abra uma das fichas.');
    expect(editor).toContain('onSelectRelationship(relationship.id)');
    expect(editor).toContain('if (event.key === \'Escape\') onClose()');
    expect(editor).toContain('Abrir origem');
    expect(editor).toContain('Abrir destino');
    expect(editor).not.toContain('relationshipsApi.create');
    expect(editor).not.toContain('relationshipsApi.update');
    expect(editor).not.toContain('relationshipsApi.remove');
  });

  it('separa visualmente a camada oficial dos fios BoardEdge e preserva as ações editáveis somente no fio', () => {
    expect(editor).toContain('styles.officialRelationship');
    expect(editor).toContain('styles.edgeLine');
    expect(editor).toContain('onSelectEdge(edge)');
    expect(edgePanel).toContain('boardApi.updateEdge(edge.id, patch)');
    expect(edgePanel).toContain('boardApi.removeEdge(edge.id)');
    expect(editor).toContain('officialRelationshipPanel');
  });

  it('mantém o jogador sem o overlay e conserva segurança server-side do grafo', () => {
    expect(playerBoard).not.toContain('relationshipsApi.graph');
    expect(playerBoard).not.toContain('officialRelationship');
    expect(relationshipService).toContain('visibleRelationshipWhere(campaignId, viewer, activeFileIds)');
    expect(relationshipService).toContain('isArchived: false');
    expect(relationshipService).toContain('isTrashed: false');
  });
});
