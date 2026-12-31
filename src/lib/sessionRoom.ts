import type { SessionPlanningStatus } from '@/types';

export type SessionChoice = { kind: 'plan' | 'file'; id: string };

export function pickInitialSession(
  plans: { id: string; order: number; status: SessionPlanningStatus }[],
  files: { id: string }[],
  requestedPlanId?: string
): SessionChoice | null {
  const ordered = [...plans].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const plan = ordered.find((item) => item.id === requestedPlanId) ?? ordered.find((item) => item.status !== 'COMPLETED') ?? ordered.at(-1);
  if (plan) return { kind: 'plan', id: plan.id };
  return files[0] ? { kind: 'file', id: files[0].id } : null;
}

/** Usa a posição porque checklists importados podem não ter ID. */
export function toggleItem<T extends { done: boolean }>(items: T[], index: number): T[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, done: !item.done } : item));
}

export function countDone(items: { done: boolean }[]) {
  return items.filter((item) => item.done).length;
}
