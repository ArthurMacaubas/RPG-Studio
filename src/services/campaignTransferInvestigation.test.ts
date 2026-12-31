import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { CampaignExportDocument } from '@/types';

const mocks = vi.hoisted(() => ({ transaction: vi.fn() }));

vi.mock('@/lib/prisma', () => ({
  prisma: { $transaction: mocks.transaction }
}));
vi.mock('@/lib/access', () => ({ assertCampaignRole: vi.fn(), assertCampaignAccess: vi.fn() }));

import { importCampaign } from './campaignTransferService';

const timestamp = '2026-08-25T12:00:00.000Z';

function documentWithInvestigation(): CampaignExportDocument {
  return {
    format: 'rpg-campaign-studio',
    version: 1,
    exportedAt: timestamp,
    campaign: { id: 'source-campaign', name: 'Campanha de investigação', description: null, system: 'CUSTOM', coverImage: null },
    customSystem: { attributes: [], skills: [], classes: [], races: [] },
    files: [{
      id: 'source-file', type: 'CLUE', name: 'Pista sintética', description: null, content: 'Conteúdo de teste', authorId: null, data: {}, isFavorite: false, isArchived: false, isTrashed: false, trashedAt: null,
      createdAt: timestamp, updatedAt: timestamp, tags: [], attachments: [], comments: [], history: []
    }],
    tags: [],
    relationships: [],
    favoriteFolders: [],
    sessions: [],
    timelineEvents: [],
    board: { nodes: [], edges: [] },
    playerMode: { isEnabled: false, visibility: [] },
    investigation: {
      hypotheses: [{
        id: 'source-hypothesis', title: 'O zelador esconde a chave', summary: 'Linha de investigação.', status: 'OPEN', createdAt: timestamp, updatedAt: timestamp,
        evidence: [{ id: 'source-evidence', fileId: 'source-file', stance: 'SUPPORTS', note: 'A pista cita o armário.', order: 0, createdAt: timestamp, updatedAt: timestamp }]
      }]
    }
  };
}

function documentWithSessionPlanning(): CampaignExportDocument {
  const document = documentWithInvestigation();
  document.sessions = [{
    id: 'source-session',
    name: 'Sessão de teste',
    date: null,
    summary: 'Resumo anterior.',
    checklist: [{ id: 'check-1', label: 'Abrir a cena', done: false }],
    objectives: [{ id: 'objective-1', label: 'Encontrar a chave', done: false }],
    agenda: [{ id: 'agenda-1', label: 'Abertura', done: false }],
    postSummary: null,
    status: 'PLANNED',
    completedAt: null,
    order: 0,
    fileIds: ['source-file'],
    hypothesisIds: ['source-hypothesis'],
    viewIds: ['source-view']
  }];
  document.board.views = [{
    id: 'source-view',
    name: 'Vista da sessão',
    kind: 'SESSION',
    description: null,
    order: 0,
    snapshot: {
      pan: { x: 0, y: 0 },
      zoom: 1,
      filters: {
        search: '', fileType: 'ALL', tagIds: [], scope: 'active', favoritesOnly: false,
        relationshipImportance: 'ALL', relationshipVisibility: 'ALL', hypothesisStatus: 'ALL', evidenceStance: 'ALL',
        layers: { files: true, officialRelationships: true, visualEdges: true, evidence: true, hypotheses: true, annotations: true }
      },
      pinIndexes: [],
      groupIndexes: []
    }
  }];
  return document;
}

function transactionTables() {
  const table = () => ({ findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: 'campanha-importada' }), createMany: vi.fn() });
  return new Proxy({} as Record<string, ReturnType<typeof table>>, { get: (tables, name: string) => (tables[name] ??= table()) });
}

const rowsOf = (tx: ReturnType<typeof transactionTables>, name: string) => tx[name]!.createMany.mock.calls.flatMap(([{ data }]) => data);

describe('importCampaign com investigação', () => {
  it('remapeia a ficha e persiste a hipótese com evidência no mesmo transaction', async () => {
    const tx = transactionTables();
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => unknown) => callback(tx));

    const result = await importCampaign('owner-1', documentWithInvestigation());

    expect(result.campaign).toEqual({ id: 'campanha-importada' });
    const [file] = rowsOf(tx, 'campaignFile');
    const [hypothesis] = rowsOf(tx, 'investigationHypothesis');
    // As rotas só aceitam cuid; um id em outro formato deixaria a ficha inutilizável no combate.
    expect(z.string().cuid().safeParse(file.id).success).toBe(true);
    expect(hypothesis).toMatchObject({ campaignId: file.campaignId, title: 'O zelador esconde a chave' });
    expect(rowsOf(tx, 'hypothesisEvidence')).toEqual([
      expect.objectContaining({ hypothesisId: hypothesis.id, fileId: file.id, stance: 'SUPPORTS', note: 'A pista cita o armário.', order: 0 })
    ]);
  });

  it('cria sessão antes dos joins e remapeia hipóteses e vistas importadas', async () => {
    const tx = transactionTables();
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => unknown) => callback(tx));

    await importCampaign('owner-1', documentWithSessionPlanning());

    const [session] = rowsOf(tx, 'session');
    expect(session).toMatchObject({ name: 'Sessão de teste', objectives: [{ id: 'objective-1', label: 'Encontrar a chave', done: false }], status: 'PLANNED' });
    expect(rowsOf(tx, 'sessionFile')).toEqual([{ sessionId: session.id, fileId: rowsOf(tx, 'campaignFile')[0].id }]);
    expect(rowsOf(tx, 'sessionHypothesis')).toEqual([{ sessionId: session.id, hypothesisId: rowsOf(tx, 'investigationHypothesis')[0].id }]);
    expect(rowsOf(tx, 'sessionBoardView')).toEqual([{ sessionId: session.id, viewId: rowsOf(tx, 'investigationBoardView')[0].id }]);
    expect(tx.session!.createMany.mock.invocationCallOrder[0]).toBeLessThan(tx.sessionFile!.createMany.mock.invocationCallOrder[0]!);
  });

  it('grava uma campanha grande com um comando por tabela', async () => {
    const tx = transactionTables();
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => unknown) => callback(tx));
    const document = documentWithInvestigation();
    const [base] = document.files;
    document.files.push(...Array.from({ length: 500 }, (_, index) => ({ ...base!, id: `extra-${index}` })));

    await importCampaign('owner-1', document);

    expect(tx.campaignFile!.createMany).toHaveBeenCalledTimes(1);
    expect(rowsOf(tx, 'campaignFile')).toHaveLength(501);
  });
});
