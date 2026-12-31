import { describe, expect, it } from 'vitest';
import { schedule, type PlanInput, type PlanningTask } from '../src/scheduler';
import { MINUTE } from '../src/scheduler/model';
import { localTime, moveTag, pinnedInterval, previewWarnings, reminderAt, toInstant } from '../src/draft';

const task = (id: string): PlanningTask => ({
  id, title: id, projectId: 'p', tagIds: [], subTaskIds: [], created: 0,
  timeEstimate: 60 * MINUTE, timeSpent: 0, isDone: false,
});
const at = (hour: number) => Date.UTC(2030, 0, 2, hour);
const input: PlanInput = {
  tasks: [task('a'), task('b')], startDay: '2030-01-02', days: 2,
  timeZone: 'UTC', projectPolicies: { p: 'MUST_INCLUDE' },
};

describe('draft editing', () => {
  it('keeps a moved and resized task pinned across replans and releases it on unpin', () => {
    const pin = pinnedInterval(input, at(9), 90 * MINUTE);
    const pinned = new Map([['b', pin]]);
    const result = schedule({ ...input, pinned });
    expect(result.blocks[0]).toMatchObject({ taskId: 'b', pinned: true, kind: 'draft', ...pin });
    expect(result.blocks[1].start).toBe(pin.end);
    expect(schedule({ ...input, pinned, mode: 'optimistic' }).blocks[0].end).toBe(pin.end);
    expect(schedule(input).blocks[0].taskId).toBe('a');
    expect(input.tasks[1].timeEstimate).toBe(60 * MINUTE);
  });

  it('retains explicit conflicts and reserves their occupied time', () => {
    const candidate = { start: at(6), end: at(8) };
    const plan = schedule(input);
    expect(previewWarnings(plan, plan.blocks[0], candidate)).toEqual(['Protected time', 'Outside allowed hours']);
    const pinned = new Map([['a', candidate], ['b', { start: at(7), end: at(9) }]]);
    const next = schedule({ ...input, pinned });
    expect(next.diagnostics.map(d => d.code)).toEqual(expect.arrayContaining([
      'BLACKOUT_CONFLICT', 'CONTEXT_CONFLICT', 'ANCHOR_OVERLAP',
    ]));
    expect(next.blocks).toHaveLength(2);
    expect(next.blocks[0].start).toBe(at(6));
  });

  it('does not let a pin move an existing appointment or include an excluded task', () => {
    const pinned = new Map([['a', { start: at(8), end: at(9) }], ['b', { start: at(10), end: at(11) }]]);
    const result = schedule({ ...input, pinned, taskIds: [],
      tasks: [{ ...task('a'), dueWithTime: at(11) }, task('b')] });
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0]).toMatchObject({ kind: 'anchor', start: at(11) });
  });

  it('reserves recovery after pinned deep work and prevents cross-day or past drops', () => {
    const pinned = new Map([['a', { start: at(9), end: at(11) }]]);
    const result = schedule({ ...input, pinned, deepWorkIds: ['a'] });
    expect(result.blocks[1].start).toBe(at(11) + 15 * MINUTE);
    expect(() => pinnedInterval(input, at(23), 120 * MINUTE)).toThrow();
    expect(() => pinnedInterval({ ...input, now: at(12) }, at(11), MINUTE)).toThrow();
    expect(() => pinnedInterval(input, at(48), MINUTE)).toThrow();
  });

  it('uses the selected time zone and rejects a skipped clock time', () => {
    const time = toInstant('2030-01-02T09:30', 'Asia/Tokyo');
    expect(time).toBe(at(0) + 30 * MINUTE);
    expect(localTime(time, 'Asia/Tokyo')).toBe('2030-01-02T09:30');
    expect(() => toInstant('2027-03-14T02:30', 'America/New_York')).toThrow();
  });

  it('resolves relative reminders after a move and preserves custom instants', () => {
    expect(reminderAt(at(10), 'none')).toBeNull();
    expect(reminderAt(at(10), 'start')).toBe(at(10));
    expect(reminderAt(at(12), 'early')).toBe(at(12) - 15 * MINUTE);
    expect(reminderAt(at(12), at(9))).toBe(at(9));
  });

  it('moves ranked tags without mutating the original order', () => {
    const tags = ['a', 'b', 'c'];
    expect(moveTag(tags, 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(moveTag(tags, 'a', 2)).toEqual(['b', 'c', 'a']);
    expect(moveTag(tags, 'b', -1)).toEqual(tags);
    expect(tags).toEqual(['a', 'b', 'c']);
  });
});
