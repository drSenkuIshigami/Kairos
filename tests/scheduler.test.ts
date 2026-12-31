import { describe, expect, it } from 'vitest';
import { schedule, type PlanInput, type PlanningTask } from '../src/scheduler';
import { MINUTE } from '../src/scheduler/model';

const hour = 60 * MINUTE;
const base: PlanInput = { startDay: '2027-01-11', timeZone: 'UTC', days: 2, tasks: [] };
const at = (h: number) => Date.parse(base.startDay + 'T00:00:00Z') + h * hour;
const task = (id: string, fields: Partial<PlanningTask> = {}): PlanningTask => ({
  id, title: id, projectId: 'p', created: 0, tagIds: [], subTaskIds: [],
  timeEstimate: hour, timeSpent: 0, isDone: false, ...fields,
});

describe('calendar', () => {
  it.each([2, 3, 4, 5, 6, 7])('plans %i calendar days and clips overnight masks', days => {
    const plan = schedule({ ...base, days });
    expect(plan.horizon).toEqual({ start: at(0), end: at(24 * days) });
    expect(plan.blackout[0]).toEqual({ start: at(0), end: at(7) });
    expect(plan.blackout.at(-1)).toEqual({ start: at(24 * days - 1), end: at(24 * days) });
    expect(plan.context).toHaveLength(days);
  });

  it.each([1, 2.5, 8])('rejects invalid horizon %i', days => {
    expect(() => schedule({ ...base, days })).toThrow(RangeError);
  });

  it.each([['2027-03-14', 47], ['2027-11-07', 49]] as const)('handles DST on %s', (startDay, hours) => {
    const plan = schedule({ ...base, startDay, timeZone: 'America/New_York' });
    expect(plan.horizon.end - plan.horizon.start).toBe(hours * hour);
    expect(plan.blackout[0].end - plan.horizon.start).toBe((hours - 41) * hour);
  });

  it('merges overlapping masks, respects now and never plans in the past', () => {
    const plan = schedule({ ...base, now: at(8), tasks: [task('a')],
      blackout: [{ start: '22:00', end: '07:30' }, { start: '07:00', end: '08:15' }] });
    expect(plan.blocks[0].start).toBe(at(17));
    expect(plan.blackout[0].end).toBe(at(8.25));
  });
});

describe('selection and ranking', () => {
  it('schedules selected leaves only, including ad-hoc branches and incomplete work', () => {
    const tasks = [
      task('p', { subTaskIds: ['child', 'done'] }),
      task('child', { parentId: 'p', subTaskIds: ['leaf'] }),
      task('done', { isDone: true }), task('leaf', { timeSpent: 15 * MINUTE }),
      task('extra', { projectId: 'q', subTaskIds: ['sub'] }),
      task('sub', { projectId: 'q', parentId: 'extra' }),
      task('skip', { projectId: 'q' }), task('declined', { wontDoOn: at(0) }),
      task('spent', { timeSpent: hour }),
    ];
    const plan = schedule({ ...base, tasks, projectIds: ['p'], taskIds: ['extra', 'leaf'] });
    expect(plan.blocks.map(b => b.taskId)).toEqual(['leaf', 'sub']);
    expect(plan.blocks[0].end - plan.blocks[0].start).toBe(45 * MINUTE);
    expect(plan.unscheduled).toEqual([]);
  });

  it('rejects missing children, duplicate IDs, multiple parents and cycles', () => {
    for (const tasks of [
      [task('a', { subTaskIds: ['missing'] })], [task('a'), task('a')],
      [task('a', { subTaskIds: ['c'] }), task('b', { subTaskIds: ['c'] }), task('c')],
      [task('a', { parentId: 'b' }), task('b', { parentId: 'a' })],
    ]) expect(() => schedule({ ...base, tasks })).toThrow();
  });

  it('ranks deadlines, numeric and legacy priorities, tag order and overdue days deterministically', () => {
    const tasks = [
      task('low', { priority: 1 }), task('high', { priority: 'high' }),
      task('urgent', { priority: 2, deadlineWithTime: at(10) }),
      task('old', { dueDay: '2027-01-10', priority: 'medium' }),
      task('tag', { tagIds: ['top'], priority: 3 }), task('next', { tagIds: ['second'], priority: 3 }),
    ];
    const input = { ...base, tasks, tagOrder: ['top', 'second'], context: [] };
    const plan = schedule(input);
    expect(plan.blocks.map(b => b.taskId)).toEqual(['urgent', 'tag', 'next', 'high', 'old', 'low']);
    expect(schedule({ ...input, tasks: [...tasks].reverse() })).toEqual(plan);
    expect(plan.diagnostics).toEqual([]);
  });

  it('uses task overrides ahead of ranked tags and project rules', () => {
    const plan = schedule({ ...base, tasks: [
      task('a', { tagIds: ['later', 'first'] }), task('b', { tagIds: ['first'] }), task('c'),
    ], projectPolicies: { p: 'EXCLUDE' }, tagOrder: ['first', 'later'],
      tagPolicies: { first: 'MUST_INCLUDE', later: 'EXCLUDE' }, taskPolicies: { b: 'CAN_INCLUDE' } });
    expect(plan.blocks.map(b => [b.taskId, b.start, b.policy])).toEqual([
      ['c', at(7), 'EXCLUDE'], ['b', at(8), 'CAN_INCLUDE'], ['a', at(9), 'MUST_INCLUDE'],
    ]);
  });
});

describe('allocation', () => {
  it('reserves appointments outside the selection, including carry-in, and reports collisions', () => {
    const plan = schedule({ ...base, projectIds: ['p'], projectPolicies: { p: 'MUST_INCLUDE' },
      tasks: [
        task('outside', { projectId: 'q', dueWithTime: at(9), timeEstimate: 2 * hour }),
        task('overlap', { dueWithTime: at(10), timeEstimate: 2 * hour }),
        task('night', { dueWithTime: at(-0.5) }), task('draft'),
      ] });
    expect(plan.blocks.find(b => b.taskId === 'draft')?.start).toBe(at(12));
    expect(plan.diagnostics.map(d => d.code)).toEqual(expect.arrayContaining([
      'ANCHOR_OVERLAP', 'BLACKOUT_CONFLICT', 'CONTEXT_CONFLICT',
    ]));
    expect(plan.blocks.filter(b => b.kind === 'anchor')).toHaveLength(3);
  });

  it('allocates constrained work before flexible work even when flexible work scores higher', () => {
    const plan = schedule({ ...base, mode: 'optimistic', tasks: [
      task('flex', { priority: 3 }), task('outside', { timeEstimate: 2 * hour }), task('inside'),
    ], taskPolicies: { flex: 'CAN_INCLUDE', inside: 'MUST_INCLUDE' } });
    expect(plan.blocks.map(b => [b.taskId, b.start])).toEqual([
      ['outside', at(7)], ['inside', at(9)], ['flex', at(10)],
    ]);
  });

  it('lets flexible work cross a zone boundary while preserving the daily reserve', () => {
    const plan = schedule({ ...base, tasks: [
      task('flex', { timeEstimate: 4 * hour }), task('work', { dueWithTime: at(11), timeEstimate: 4 * hour }),
    ], taskPolicies: { flex: 'CAN_INCLUDE', work: 'MUST_INCLUDE' } });
    expect(plan.blocks.map(b => [b.taskId, b.start, b.end])).toEqual([
      ['flex', at(7), at(11)], ['work', at(11), at(15)],
    ]);
  });

  it('counts fixed deep work against the cap and reserves recovery before the next task', () => {
    const plan = schedule({ ...base, tasks: [
      task('fixed', { dueWithTime: at(9), timeEstimate: 3 * hour }),
      task('deep', { timeEstimate: 2 * hour }), task('next'),
    ], deepWorkIds: ['fixed', 'deep'], projectPolicies: { p: 'MUST_INCLUDE' },
      interruptionFraction: 0 });
    expect(plan.blocks.map(b => [b.taskId, b.start])).toEqual([
      ['fixed', at(9)], ['next', at(12)], ['deep', at(33)],
    ]);
    expect(plan.blocks[2].recoveryUntil).toBe(at(35.25));
  });

  it('uses the parent deadline and preserves the input on repeated runs', () => {
    const input = { ...base, tasks: [
      task('parent', { subTaskIds: ['child'], deadlineWithTime: at(7.5) }), task('child'),
    ] };
    const original = structuredClone(input);
    const plan = schedule(input);
    expect(plan.diagnostics).toContainEqual({ taskId: 'child', code: 'DEADLINE_AT_RISK' });
    expect(schedule(input)).toEqual(plan);
    expect(input).toEqual(original);
  });

  it('reserves a quarter of remaining work capacity and removes that reserve in sprint mode', () => {
    const input: PlanInput = { ...base, projectPolicies: { p: 'MUST_INCLUDE' },
      tasks: [task('a', { timeEstimate: 6 * hour }), task('b', { timeEstimate: 2 * hour })] };
    expect(schedule(input).blocks[1].start).toBe(at(33));
    expect(schedule({ ...input, mode: 'optimistic' }).blocks[1].start).toBe(at(15));
  });

  it('enforces deep-work caps and keeps recovery time free', () => {
    const input: PlanInput = { ...base, tasks: ['a', 'b', 'c'].map(id => task(id, { timeEstimate: 2 * hour })),
      deepWorkIds: ['a', 'b', 'c'], projectPolicies: { p: 'MUST_INCLUDE' }, deepWorkMinutes: 120 };
    const plan = schedule(input);
    expect(plan.blocks.map(b => b.start)).toEqual([at(9), at(33)]);
    expect(plan.blocks[0].recoveryUntil).toBe(at(11.25));
    expect(plan.unscheduled).toEqual(['c']);
    expect(plan.diagnostics).toContainEqual({ taskId: 'c', code: 'DEEP_WORK_CAP_REACHED' });
    const sprint = schedule({ ...input, mode: 'optimistic' });
    expect(sprint.blocks.map(b => b.start)).toEqual([at(9), at(11), at(13)]);
    expect(sprint.diagnostics).toContainEqual({ taskId: 'b', code: 'DEEP_WORK_CAP_REACHED' });
  });

  it('reports missing estimates, missed deadlines and work that cannot fit', () => {
    const plan = schedule({ ...base, tasks: [
      task('unknown', { timeEstimate: 0 }), task('large', { timeEstimate: 30 * hour }),
      task('late', { deadlineDay: '2027-01-10' }),
    ] });
    expect(plan.unscheduled).toEqual(['large', 'unknown']);
    expect(plan.diagnostics).toEqual(expect.arrayContaining([
      { taskId: 'unknown', code: 'UNESTIMATED_TASKS_FOUND' },
      { taskId: 'large', code: 'OVER_CAPACITY' }, { taskId: 'late', code: 'DEADLINE_AT_RISK' },
    ]));
  });

  it('calibrates completed project history from daily totals without counting parents twice', () => {
    const input: PlanInput = { ...base, tasks: [task('a', { timeSpent: 30 * MINUTE })],
      history: [
        task('old', { isDone: true, timeSpentOnDay: { '2027-01-01': hour, '2027-01-02': hour } }),
        task('parent', { subTaskIds: ['old'], isDone: true, timeSpent: 8 * hour }),
        task('other', { projectId: 'q', isDone: true, timeSpent: 10 * hour }),
        task('future', { isDone: true, doneOn: at(20), timeSpent: 5 * hour }),
      ] };
    const block = schedule(input).blocks[0];
    expect(block.end - block.start).toBe(1.5 * hour);
    const raw = schedule({ ...input, mode: 'optimistic' }).blocks[0];
    expect(raw.end - raw.start).toBe(0.5 * hour);
  });
});
