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

type Item = { id: string; label: string; done: boolean; minutes?: number };
type Played = { name: string; order: number; status: SessionPlanningStatus; agenda: Item[]; objectives: Item[] };

/** O que a última sessão jogada deixou por fazer. Vale só enquanto não existe outra depois dela. */
export function leftovers(plans: Played[]) {
  const last = [...plans].sort((a, b) => a.order - b.order).at(-1);
  if (last?.status !== 'COMPLETED') return null;
  const open = (items: Item[]) => items.filter((item) => !item.done).map(({ id, label, minutes }) => ({ id, label, done: false, ...(minutes ? { minutes } : {}) }));
  const agenda = open(last.agenda);
  const objectives = open(last.objectives);
  return agenda.length + objectives.length ? { from: last.name, agenda, objectives, count: agenda.length + objectives.length } : null;
}

type Scene = { done: boolean; minutes?: number; seconds?: number };

/** Tempo já gasto nas cenas concluídas. */
export function spentSeconds(agenda: Scene[]) {
  return agenda.reduce((sum, scene) => sum + (scene.done ? scene.seconds ?? 0 : 0), 0);
}

/** A cena em andamento é a primeira ainda não concluída; o tempo dela é o que sobra das anteriores. */
export function sceneClock(agenda: Scene[], elapsed: number) {
  const current = agenda.findIndex((scene) => !scene.done);
  const seconds = current < 0 ? 0 : Math.max(0, elapsed - spentSeconds(agenda));
  const reached = agenda.filter((scene, index) => scene.done || index === current);
  const timed = reached.length > 0 && reached.every((scene) => scene.minutes);
  // Só há atraso quando o tempo previsto de tudo o que já passou se esgotou.
  const lateMinutes = timed ? Math.floor((elapsed - reached.reduce((sum, scene) => sum + (scene.minutes ?? 0) * 60, 0)) / 60) : null;
  return { current, seconds, lateMinutes };
}

/** Conclui ou reabre uma cena. Concluir a cena em andamento guarda quanto ela durou. */
export function toggleScene<T extends Scene>(agenda: T[], index: number, elapsed: number): T[] {
  const { current, seconds } = sceneClock(agenda, elapsed);
  return agenda.map((scene, sceneIndex) => {
    if (sceneIndex !== index) return scene;
    const { seconds: _spent, ...rest } = scene;
    const finished = !scene.done && index === current && seconds > 0 ? { seconds } : {};
    return { ...rest, done: !scene.done, ...finished } as T;
  });
}
