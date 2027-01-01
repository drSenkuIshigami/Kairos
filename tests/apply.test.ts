import { describe, expect, it, vi } from 'vitest';
import { applyChange } from '../src/apply';
import type { Change, Patch } from '../src/changes';
import type { PlanningTask } from '../src/scheduler/model';

const before: PlanningTask = {
  id: 'a', title: 'Review a report', created: 1, modified: 2, isDone: false, projectId: 'p',
  subTaskIds: [], tagIds: [], timeEstimate: 3600000, timeSpent: 0, dueDay: '2030-01-02',
};
const patch: Patch = { dueWithTime: Date.UTC(2030, 0, 2, 10), dueDay: undefined };
const change: Change = { before, patch, warnings: [] };

describe('confirmed scheduling writes', () => {
  it('applies only the previewed fields and checks the result', async () => {
    const current = { ...before };
    const host = {
      getTasks: async () => [current],
      updateTask: vi.fn(async (_id: string, update: Patch) => { Object.assign(current, update); }),
    };
    expect(await applyChange(host, change, 0)).toBe('applied');
    expect(host.updateTask).toHaveBeenCalledOnce();
    expect(host.updateTask).toHaveBeenCalledWith('a', patch);
    expect(current.dueDay).toBeUndefined();
  });

  it('skips a missing or changed target without writing', async () => {
    const updateTask = vi.fn();
    const edits: Partial<PlanningTask>[] = [
      { title: 'New title' }, { modified: 3 }, { timeSpent: 1 }, { isDone: true },
      { parentId: 'b' }, { subTaskIds: ['child'] }, { remindAt: 1 }, { dueDay: '2030-01-03' },
      { deadlineDay: '2030-01-05' }, { priority: 3 }, { tagIds: ['focus'] },
    ];
    for (const fields of edits) {
      const getTasks = async () => [{ ...before, ...fields }];
      expect(await applyChange({ getTasks, updateTask }, change, 0)).toBe('conflict');
    }
    expect(await applyChange({ getTasks: async () => [], updateTask }, change, 0)).toBe('conflict');
    expect(await applyChange({ getTasks: async () => [before], updateTask }, change, patch.dueWithTime! + 1)).toBe('conflict');
    expect(updateTask).not.toHaveBeenCalled();
  });

  it('does not repeat a write after a lost acknowledgement', async () => {
    const current = { ...before };
    const host = {
      getTasks: async () => [current],
      updateTask: vi.fn(async () => { Object.assign(current, patch); throw new Error('Interrupted'); }),
    };
    expect(await applyChange(host, change, 0)).toBe('failed');
    expect(await applyChange(host, change, 0)).toBe('applied');
    expect(host.updateTask).toHaveBeenCalledTimes(1);
  });

  it('does not report success when a host returns without changing the task', async () => {
    const host = { getTasks: async () => [before], updateTask: vi.fn() };
    expect(await applyChange(host, change, 0)).toBe('failed');
    expect(host.updateTask).toHaveBeenCalledTimes(1);
  });
});
