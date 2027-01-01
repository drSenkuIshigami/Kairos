import type { Change, Patch } from './changes';
import type { PlanningTask } from './scheduler/model';

export interface TaskHost {
  getTasks(): Promise<PlanningTask[]>;
  updateTask(id: string, patch: Patch): Promise<void>;
}

export type Outcome = 'applied' | 'conflict' | 'failed';

function matches(task: PlanningTask, fields: Patch): boolean {
  return (Object.keys(fields) as (keyof Patch)[]).every(key =>
    (task[key] ?? null) === (fields[key] ?? null));
}

function unchanged(before: PlanningTask, current: PlanningTask): boolean {
  return !current.isDone && current.wontDoOn == null && !current.subTaskIds.length &&
    before.title === current.title && before.projectId === current.projectId &&
    before.parentId === current.parentId && before.timeSpent === current.timeSpent &&
    before.timeEstimate === current.timeEstimate && before.dueDay === current.dueDay &&
    before.dueWithTime === current.dueWithTime && before.remindAt === current.remindAt &&
    before.deadlineDay === current.deadlineDay && before.deadlineWithTime === current.deadlineWithTime &&
    before.updated === current.updated && before.modified === current.modified &&
    before.priority === current.priority && before.created === current.created &&
    before.tagIds.length === current.tagIds.length && before.tagIds.every((id, i) => id === current.tagIds[i]);
}

export async function applyChange(host: TaskHost, change: Change, now = Date.now()): Promise<Outcome> {
  const { before, patch, blocked } = change;
  if (blocked) return 'conflict';
  const getCurrent = async () => (await host.getTasks()).find(t => t.id === before.id);
  try {
    const current = await getCurrent();
    if (!current || current.isDone || current.wontDoOn != null || current.subTaskIds.length) return 'conflict';
    if (matches(current, patch)) return 'applied';
    if (!unchanged(before, current) || (patch.dueWithTime != null && patch.dueWithTime < now) ||
        (patch.remindAt != null && patch.remindAt < now)) return 'conflict';
    await host.updateTask(before.id, patch);
    const saved = await getCurrent();
    return saved && matches(saved, patch) ? 'applied' : 'failed';
  } catch {
    // A rejected or interrupted call may already have reached the store.
    return 'failed';
  }
}
