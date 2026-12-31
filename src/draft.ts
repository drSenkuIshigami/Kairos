import { Temporal } from '@js-temporal/polyfill';
import { calendar, coveredMs } from './scheduler/calendar';
import { MINUTE, overlaps, type Interval, type PlanInput, type Block } from './scheduler/model';
import { schedule } from './scheduler';

export type Reminder = 'none' | 'start' | 'early' | number;

export function reminderAt(start: number, reminder: Reminder): number | null {
  if (reminder === 'none') return null;
  if (reminder === 'start') return start;
  if (reminder === 'early') return start - 15 * MINUTE;
  return reminder;
}

export function localTime(instant: number, zone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(instant).toZonedDateTimeISO(zone)
    .toPlainDateTime().toString({ smallestUnit: 'minute' });
}

export function toInstant(local: string, zone: string): number {
  const date = Temporal.PlainDateTime.from(local);
  const instant = date.toZonedDateTime(zone);
  if (!instant.toPlainDateTime().equals(date)) throw new Error('This time is skipped by a clock change.');
  return instant.epochMilliseconds;
}

export function pinnedInterval(input: PlanInput, start: number, duration: number): Interval {
  const { boundaries } = calendar(input);
  const day = boundaries.findIndex((end, i) => start >= boundaries[i - 1] && start < end);
  if (day < 1 || start < (input.now ?? boundaries[0]) || !Number.isFinite(duration) ||
      duration < MINUTE || start + duration > boundaries[day]) {
    throw new Error('Choose a future time and a duration that fits within one day.');
  }
  return { start, end: start + duration };
}

export function previewWarnings(plan: ReturnType<typeof schedule>, block: Block, proposed: Interval): string[] {
  const messages: string[] = [];
  if (plan.blackout.some(mask => overlaps(mask, proposed))) messages.push('Protected time');
  if (plan.blocks.some(other => other.taskId !== block.taskId &&
      overlaps({ start: other.start, end: other.recoveryUntil ?? other.end }, proposed))) {
    messages.push('Overlaps another block or break');
  }
  const inside = coveredMs(proposed, plan.context);
  if ((block.policy === 'EXCLUDE' && inside > 0) ||
      (block.policy === 'MUST_INCLUDE' && inside !== proposed.end - proposed.start)) {
    messages.push('Outside allowed hours');
  }
  return messages;
}

export function moveTag(order: string[], id: string, position: number): string[] {
  if (!order.includes(id) || position < 0 || position >= order.length) return order;
  const next = order.filter(tag => tag !== id);
  next.splice(position, 0, id);
  return next;
}
