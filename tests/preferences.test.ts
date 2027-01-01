import { describe, expect, it } from 'vitest';
import { displayDate, parseDate, readPreferences, windowStart } from '../src/preferences';
import { describeChange } from '../src/changes';
import { type PlanningTask } from '../src/scheduler/model';

describe('planning preferences', () => {
  const week = { days: 7, calendar: 'persian', firstDay: 6 } as const;

  it('reads legacy windows and validates saved calendar and weekday values', () => {
    expect(readPreferences(null)).toEqual({ days: 7, calendar: 'gregory', firstDay: 1 });
    expect(readPreferences('{"version":1,"days":4}')).toEqual({ days: 4, calendar: 'gregory', firstDay: 1 });
    expect(readPreferences(JSON.stringify({ version: 2, ...week }))).toEqual(week);
    for (const invalid of [{ firstDay: 0 }, { firstDay: 8 }, { calendar: 'unknown' }, { days: 1 }]) {
      expect(() => readPreferences(JSON.stringify({ version: 2, ...week, ...invalid }))).toThrow();
    }
  });

  it('aligns a full week across the year boundary and keeps shorter windows on today', () => {
    expect(windowStart('2025-01-01', week)).toBe('2024-12-28');
    expect(windowStart('2025-01-01', { ...week, firstDay: 3 })).toBe('2025-01-01');
    expect(windowStart('2025-01-01', { ...week, firstDay: 7 })).toBe('2024-12-29');
    expect(windowStart('2025-01-01', { ...week, days: 6 })).toBe('2025-01-01');
  });

  it('round-trips dates and local times across the Persian new year', () => {
    expect(displayDate('2025-03-20', 'persian')).toBe('1403/12/30');
    expect(parseDate('۱۴۰۳/۱۲/۳۰', 'persian')).toBe('2025-03-20');
    const local = '2025-03-21T09:15';
    expect(displayDate(local, 'persian')).toBe('1404/01/01 09:15');
    expect(parseDate('۱۴۰۴/۰۱/۰۱ ۰۹:۱۵', 'persian', true)).toBe(local);
    expect(parseDate(displayDate(local, 'gregory'), 'gregory', true)).toBe(local);
  });

  it('rejects invalid dates and missing or invalid times', () => {
    expect(() => parseDate('1404/12/30', 'persian')).toThrow();
    expect(() => parseDate('1404/01/01', 'persian', true)).toThrow();
    expect(() => parseDate('1404/01/01 25:00', 'persian', true)).toThrow();
  });

  it('formats review dates in the chosen calendar and local zone', () => {
    const before: PlanningTask = {
      id: 'a', title: 'Outline', created: 0, projectId: 'p', tagIds: [], subTaskIds: [],
      isDone: false, timeEstimate: 0, timeSpent: 0, dueDay: '2025-03-20',
    };
    const patch = { dueWithTime: Date.UTC(2025, 2, 20, 23, 30) };
    expect(describeChange({ before, patch, warnings: [] }, 'Asia/Tokyo', 'persian'))
      .toEqual(['Schedule · 1403/12/30 → 1404/01/01 08:30']);
  });
});
