import { date, midnight } from './calendar';
import { compareId, MINUTE, type PlanningTask, type PlanInput, type Policy } from './model';

export interface Leaf {
  task: PlanningTask;
  selected: boolean;
  policy: Policy;
  deadline: number;
  score: number;
  deep: boolean;
}

function parentMap(tasks: readonly PlanningTask[]) {
  const byId = new Map(tasks.map(task => [task.id, task]));
  if (byId.size !== tasks.length) throw new Error('Duplicate task ID');
  const parents = new Map<string, string>();
  function link(child: string, parent: string) {
    if (!byId.has(child) || !byId.has(parent)) throw new Error('Missing task in hierarchy');
    if (parents.has(child) && parents.get(child) !== parent) throw new Error('Multiple parents');
    parents.set(child, parent);
  }
  for (const task of tasks) {
    if (task.parentId) link(task.id, task.parentId);
    for (const child of task.subTaskIds) link(child, task.id);
  }
  return { byId, parents };
}

function dueLimit(task: PlanningTask, zone: string): number {
  if (task.deadlineWithTime != null) return task.deadlineWithTime;
  if (task.deadlineDay) return midnight(date(task.deadlineDay).add({ days: 1 }), zone);
  return Infinity;
}

function priority(task: PlanningTask): number {
  const value = task.priority;
  if (typeof value === 'number') return value;
  return value === 'high' ? 3 : value === 'medium' ? 2 : value === 'low' ? 1 : 0;
}

export function extractLeaves(input: PlanInput, start: number): Leaf[] {
  const { byId, parents } = parentMap(input.tasks);
  const branches = new Set(parents.values());
  const projects = new Set(input.projectIds);
  const selected = new Set(input.taskIds);
  const all = !input.projectIds && !input.taskIds;
  const tags = [...new Set(input.tagOrder ?? [])];
  const ranks = new Map(tags.map((tag, i) => [tag, (tags.length - i) / tags.length]));
  const deep = new Set(input.deepWorkIds);
  const leaves: Leaf[] = [];
  for (const task of byId.values()) {
    const chain: PlanningTask[] = [];
    const seen = new Set<string>();
    let current: PlanningTask | undefined = task;
    while (current) {
      if (seen.has(current.id)) throw new Error('Cycle in task hierarchy');
      seen.add(current.id);
      chain.push(current);
      const parent = parents.get(current.id);
      current = parent ? byId.get(parent) : undefined;
    }
    if (branches.has(task.id) || task.isDone || task.wontDoOn != null) continue;
    const included = all || chain.some(t => selected.has(t.id) ||
      (t.projectId !== null && projects.has(t.projectId)));
    const orderedTags = [...new Set(chain.flatMap(t => t.tagIds))].sort((a, b) =>
      (ranks.get(b) ?? 0) - (ranks.get(a) ?? 0) || compareId(a, b));
    const tagPolicy = orderedTags.map(t => input.tagPolicies?.[t]).find(Boolean);
    const override = chain.map(t => input.taskPolicies?.[t.id]).find(Boolean);
    const projectId = chain.find(t => t.projectId !== null)?.projectId;
    const policy = override ?? tagPolicy ??
      (projectId ? input.projectPolicies?.[projectId] : undefined) ?? 'EXCLUDE';
    const deadline = Math.min(...chain.map(t => dueLimit(t, input.timeZone)));
    const due = task.dueDay ? midnight(date(task.dueDay), input.timeZone) : Infinity;
    const urgency = Number.isFinite(deadline) ? 4 / (1 + Math.max(0, deadline - start) / (1440 * MINUTE)) : 0;
    const score = priority(task) + (ranks.get(orderedTags[0]) ?? 0) +
      urgency + (due < start ? 1 : 0);
    leaves.push({ task, selected: included, policy, deadline, score,
      deep: chain.some(t => deep.has(t.id)) });
  }
  return leaves.sort((a, b) => b.score - a.score || a.deadline - b.deadline ||
    compareId(a.task.id, b.task.id));
}

export function calibration(history: readonly PlanningTask[], before: number) {
  const totals = new Map<string | null, { estimated: number; spent: number }>();
  for (const task of history) {
    if (!task.isDone || task.subTaskIds.length || task.wontDoOn != null ||
        (task.doneOn != null && task.doneOn > before) || task.timeEstimate <= 0) continue;
    const perDay = Object.values(task.timeSpentOnDay ?? {});
    const spent = perDay.length ? perDay.reduce((sum, ms) => sum + ms, 0) : task.timeSpent;
    if (!Number.isFinite(spent) || spent <= 0 || !Number.isFinite(task.timeEstimate)) continue;
    const total = totals.get(task.projectId) ?? { estimated: 0, spent: 0 };
    total.spent += spent;
    total.estimated += task.timeEstimate;
    totals.set(task.projectId, total);
  }
  return (projectId: string | null) => {
    const total = totals.get(projectId);
    return total ? Math.max(0.5, Math.min(3, total.spent / total.estimated)) : 1;
  };
}
