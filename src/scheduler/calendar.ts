import { Temporal } from '@js-temporal/polyfill';
import { overlaps, type Interval, type PlanInput, type Window } from './model';

export function date(value: string): Temporal.PlainDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Expected YYYY-MM-DD');
  return Temporal.PlainDate.from(value);
}

function time(value: string): Temporal.PlainTime {
  if (!/^\d{2}:\d{2}$/.test(value)) throw new RangeError('Expected HH:mm');
  return Temporal.PlainTime.from(value);
}

export function midnight(day: Temporal.PlainDate, zone: string): number {
  return day.toZonedDateTime(zone).epochMilliseconds;
}

export function merge(intervals: Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const slot of intervals.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && last.end >= slot.start) last.end = Math.max(last.end, slot.end);
    else merged.push({ ...slot });
  }
  return merged;
}

function windows(start: Temporal.PlainDate, days: number, zone: string,
                 masks: readonly Window[], horizon: Interval): Interval[] {
  const ranges: Interval[] = [];
  for (const mask of masks) {
    const from = time(mask.start);
    const to = time(mask.end);
    const order = Temporal.PlainTime.compare(from, to);
    if (!order) throw new RangeError('A window needs distinct start and end times');
    // Include the previous evening for overnight windows.
    for (let i = -1; i < days; i++) {
      const day = start.add({ days: i });
      const endDay = order > 0 ? day.add({ days: 1 }) : day;
      const begin = day.toZonedDateTime({ timeZone: zone, plainTime: from }).epochMilliseconds;
      const end = endDay.toZonedDateTime({ timeZone: zone, plainTime: to }).epochMilliseconds;
      const range = { start: Math.max(begin, horizon.start), end: Math.min(end, horizon.end) };
      if (range.start < range.end) ranges.push(range);
    }
  }
  return merge(ranges);
}

export function calendar(input: PlanInput) {
  const count = input.days ?? 7;
  if (!Number.isInteger(count) || count < 2 || count > 7) throw new RangeError('Plan 2–7 days');
  const start = date(input.startDay);
  const zone = input.timeZone;
  const boundaries = Array.from({ length: count + 1 }, (_, i) =>
    midnight(start.add({ days: i }), zone));
  const horizon = { start: boundaries[0], end: boundaries[count] };
  const blackout = windows(start, count, zone, input.blackout ?? [
    { start: '23:00', end: '07:00' },
  ], horizon);
  const context = windows(start, count, zone, input.context ?? [
    { start: '09:00', end: '17:00' },
  ], horizon);
  return { boundaries, horizon, blackout, context };
}

export function subtract(slots: Interval[], busy: Interval): Interval[] {
  return slots.flatMap(slot => {
    if (!overlaps(slot, busy)) return [slot];
    const parts: Interval[] = [];
    if (slot.start < busy.start) parts.push({ start: slot.start, end: busy.start });
    if (busy.end < slot.end) parts.push({ start: busy.end, end: slot.end });
    return parts;
  });
}

export function coveredMs(range: Interval, intervals: Interval[]): number {
  return intervals.reduce((ms, part) =>
    ms + Math.max(0, Math.min(range.end, part.end) - Math.max(range.start, part.start)), 0);
}
