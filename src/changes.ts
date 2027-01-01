import { MINUTE, type Plan, type PlanningTask } from './scheduler/model';
import { displayDate, type CalendarSystem } from './preferences';
import { localTime } from './draft';

export type Patch = Pick<Partial<PlanningTask>, 'dueDay' | 'dueWithTime' | 'timeEstimate' | 'remindAt'>;

export interface Change {
  before: PlanningTask;
  patch: Patch;
  warnings: string[];
  blocked?: string;
}

export function preview(plan: Plan, tasks: readonly PlanningTask[], now: number): Change[] {
  const byId = new Map(tasks.map(task => [task.id, task]));
  const changes: Change[] = [];
  for (const block of plan.blocks) {
    const before = byId.get(block.taskId);
    if (!before || before.isDone || before.wontDoOn != null || before.subTaskIds.length) continue;
    const patch: Patch = {};
    if (block.kind === 'draft') {
      if (before.dueWithTime !== block.start || before.dueDay != null) {
        patch.dueWithTime = block.start;
        patch.dueDay = undefined;
      }
      const total = before.timeSpent + block.end - block.start;
      if (total !== before.timeEstimate) patch.timeEstimate = total;
    }
    if (block.remindAt !== undefined && block.remindAt !== (before.remindAt ?? null)) {
      // The iframe passes structured clones. An explicit undefined clears the optional field.
      patch.remindAt = block.remindAt ?? undefined;
    }
    if (!Object.keys(patch).length) continue;
    const warnings = plan.diagnostics
      .filter(d => d.taskId === block.taskId || d.otherTaskId === block.taskId)
      .map(d => d.code.toLowerCase().replaceAll('_', ' '));
    const change: Change = { before, patch, warnings };
    if (block.kind === 'draft' && block.start < now) change.blocked = 'Start time has passed.';
    if (patch.remindAt != null && (patch.remindAt < now || patch.remindAt > block.start)) {
      change.blocked = 'Choose a future reminder at or before the start.';
    }
    changes.push(change);
  }
  return changes;
}

export function describeChange({ before, patch }: Change, zone: string, system: CalendarSystem = 'gregory'): string[] {
  const date = (value: number | null | undefined) => value == null
    ? 'None'
    : displayDate(localTime(value, zone), system).replace('T', ' ');
  const minutes = (ms: number) => (ms / MINUTE).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' min';
  const lines: string[] = [];
  if ('dueWithTime' in patch) {
    const day = before.dueDay ? displayDate(before.dueDay, system) : 'Unscheduled';
    const from = before.dueWithTime == null ? day : date(before.dueWithTime);
    lines.push('Schedule · ' + from + ' → ' + date(patch.dueWithTime));
  }
  if ('timeEstimate' in patch) {
    lines.push('Total estimate · ' + minutes(before.timeEstimate) + ' → ' + minutes(patch.timeEstimate!));
  }
  if ('remindAt' in patch) {
    lines.push('Reminder · ' + date(before.remindAt) + ' → ' + date(patch.remindAt));
  }
  return lines;
}
