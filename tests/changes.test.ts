import { describe, expect, it } from 'vitest';
import { preview, describeChange } from '../src/changes';
import { MINUTE, type PlanningTask, type Plan, type Block } from '../src/scheduler/model';

const start = Date.UTC(2030, 0, 2, 10);
const task: PlanningTask = {
  id: 'a', title: 'Prepare a brief', created: 0, projectId: 'p', tagIds: [], subTaskIds: [],
  isDone: false, timeEstimate: 90 * MINUTE, timeSpent: 30 * MINUTE, dueDay: '2030-01-02',
};
const block: Block = {
  taskId: 'a', start, end: start + 60 * MINUTE, policy: 'CAN_INCLUDE', kind: 'draft', score: 0,
};
const plan: Plan = {
  horizon: { start: 0, end: start + 86400000 }, blocks: [block],
  blackout: [], context: [], diagnostics: [], unscheduled: [],
};

describe('change preview', () => {
  it('shows the date to timed transition and preserves tracked time in a resized estimate', () => {
    const resized = { ...block, end: start + 45 * MINUTE, remindAt: start - 15 * MINUTE };
    const changes = preview({ ...plan, blocks: [resized] }, [task], 0);
    expect(changes[0].patch).toStrictEqual({
      dueWithTime: start, dueDay: undefined, timeEstimate: 75 * MINUTE, remindAt: start - 15 * MINUTE,
    });
    expect(describeChange(changes[0], 'UTC')).toEqual([
      'Schedule · 2030-01-02 → 2030-01-02 10:00',
      'Total estimate · 90 min → 75 min',
      'Reminder · None → 2030-01-02 09:45',
    ]);
    expect(task.dueDay).toBe('2030-01-02');
  });

  it('omits unchanged fields, completed tasks and branches', () => {
    expect(preview(plan, [task], 0)[0].patch).toStrictEqual({ dueWithTime: start, dueDay: undefined });
    for (const fields of [{ isDone: true }, { subTaskIds: ['c'] }, { wontDoOn: 1 }]) {
      expect(preview(plan, [{ ...task, ...fields }], 0)).toEqual([]);
    }
  });

  it('keeps appointments fixed and supports explicit reminder removal', () => {
    const fixed = { ...block, kind: 'anchor' as const };
    const existing = { ...task, dueDay: undefined, dueWithTime: start, remindAt: start - MINUTE };
    expect(preview({ ...plan, blocks: [fixed] }, [existing], 0)).toEqual([]);
    const changes = preview({ ...plan, blocks: [{ ...fixed, remindAt: null }] }, [existing], 0);
    expect(changes[0].patch).toStrictEqual({ remindAt: undefined });
    expect(describeChange(changes[0], 'UTC')[0]).toContain('→ None');
  });

  it('marks expired changes and preserves warnings for review', () => {
    const changes = preview({ ...plan, diagnostics: [{ taskId: 'a', code: 'BLACKOUT_CONFLICT' }] },
      [task], start + 1);
    expect(changes[0].warnings).toEqual(['blackout conflict']);
    expect(changes[0].blocked).toBeTruthy();
    const expired = preview({ ...plan, blocks: [{ ...block, remindAt: start - MINUTE }] }, [task], start);
    expect(expired[0].blocked).toBeTruthy();
  });
});
