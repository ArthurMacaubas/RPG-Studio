import { prisma } from '@/lib/prisma';
import { computeCampaignHealth } from '@/services/campaignHealthService';
import { campaignShellService } from '@/services/campaignShellService';
import { getCampaignAccess } from '@/lib/access';
import { DomainError } from '@/lib/apiErrors';
import { audienceOf, canSee } from '@/lib/fileAccess';
import { hitPointsOf } from '@/lib/sheetRules';
import { sheetData } from '@/services/sheetService';
import { tableService } from '@/services/tableService';
import type { SessionPlanItem } from '@/types';

const RECENT = 12;
const planItems = (value: unknown) => (Array.isArray(value) ? value : []) as SessionPlanItem[];

export const campaignDashboardService = {
  async get(campaignId: string) {
    const access = await getCampaignAccess(campaignId);
    if (access.role !== 'OWNER') throw new DomainError('Dashboard administrativo indisponível para jogador.', 404);
    const [files, history, session, hypotheses, players, encounter, health, last, party] = await Promise.all([
      prisma.campaignFile.findMany({
        where: { campaignId, isTrashed: false, isArchived: false },
        select: { type: true, restrictToGrants: true, playerVisibility: { select: { isVisible: true } }, grants: { select: { userId: true, canView: true } }, _count: { select: { relationshipsFrom: true, relationshipsTo: true } } }
      }),
      // Cada arquivo aparece uma vez, com a última mudança; por isso a leitura busca mais do que mostra.
      prisma.fileHistoryEntry.findMany({
        where: { file: { campaignId, isTrashed: false } },
        orderBy: { createdAt: 'desc' },
        take: RECENT * 8,
        select: { id: true, action: true, summary: true, createdAt: true, file: { select: { id: true, name: true, type: true } } }
      }),
      // Mesma ordem usada pela Sala para escolher o planejamento inicial.
      prisma.session.findFirst({
        where: { campaignId, status: 'PLANNED' },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, date: true, checklist: true, agenda: true, files: { where: { file: { isTrashed: false } }, select: { file: { select: { type: true } } } } }
      }),
      prisma.investigationHypothesis.findMany({
        where: { campaignId, status: 'OPEN' },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: { id: true, title: true, evidence: { select: { stance: true } } }
      }),
      campaignShellService.players(campaignId),
      prisma.combatEncounter.findFirst({
        where: { campaignId, status: { not: 'ENDED' } },
        orderBy: { updatedAt: 'desc' },
        select: { name: true, status: true, _count: { select: { participants: true } } }
      }),
      computeCampaignHealth(campaignId),
      prisma.session.findFirst({ where: { campaignId, status: 'COMPLETED' }, orderBy: [{ order: 'desc' }, { id: 'desc' }], select: { id: true, name: true, postSummary: true, agenda: true, objectives: true } }),
      tableService.party(campaignId)
    ]);

    const seen = new Set<string>();
    const recent = history.filter(({ file }) => !seen.has(file.id) && seen.add(file.id)).slice(0, RECENT);
    const visible = files.map((file) => ({ type: file.type, audience: audienceOf(file) }));
    const clues = visible.filter((file) => file.type === 'CLUE');
    const checklist = planItems(session?.checklist);
    const agenda = planItems(session?.agenda);

    return {
      fileCount: files.length,
      clueCount: clues.length,
      recent,
      last: last && { id: last.id, name: last.name, summary: last.postSummary?.trim() || null, pending: [...planItems(last.agenda), ...planItems(last.objectives)].filter((item) => !item.done).map((item) => item.label) },
      party: party.map(({ id, name, data }) => ({ id, name, life: hitPointsOf(sheetData(data)) })),
      session: session && {
        id: session.id,
        name: session.name,
        date: session.date,
        checklist: { done: checklist.filter((item) => item.done).length, total: checklist.length },
        agenda: { scenes: agenda.length, minutes: agenda.reduce((sum, item) => sum + (item.minutes ?? 0), 0) },
        files: { total: session.files.length, clues: session.files.filter(({ file }) => file.type === 'CLUE').length }
      },
      encounter: encounter && { name: encounter.name, active: encounter.status === 'IN_PROGRESS', participants: encounter._count.participants },
      hypotheses: hypotheses.map(({ id, title, evidence }) => ({ id, title, support: evidence.filter((item) => item.stance === 'SUPPORTS').length, contradict: evidence.filter((item) => item.stance === 'CONTRADICTS').length })),
      players: players.map((player) => ({ ...player, files: visible.filter((file) => canSee(file.audience, player.id)).length, clues: clues.filter((file) => canSee(file.audience, player.id)).length })),
      unlinked: files.filter((file) => file._count.relationshipsFrom + file._count.relationshipsTo === 0).length,
      hiddenClues: clues.filter((file) => file.audience !== 'ALL' && file.audience.length === 0).length,
      health
    };
  }
};
