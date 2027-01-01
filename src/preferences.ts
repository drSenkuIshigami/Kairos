import { Temporal } from '@js-temporal/polyfill';
import { date } from './scheduler/calendar';

export type CalendarSystem = 'gregory' | 'persian';

export interface Preferences {
  days: number;
  calendar: CalendarSystem;
  firstDay: number;
}

export function readPreferences(raw: string | null): Preferences {
  const saved = raw == null ? { version: 1, days: 7 } : JSON.parse(raw);
  if (!Number.isInteger(saved.days) || saved.days < 2 || saved.days > 7) {
    throw new Error('Unsupported settings');
  }
  if (saved.version === 1) return { days: saved.days, calendar: 'gregory', firstDay: 1 };
  const { days, calendar, firstDay } = saved;
  if (saved.version !== 2 || (calendar !== 'gregory' && calendar !== 'persian') ||
      !Number.isInteger(firstDay) || firstDay < 1 || firstDay > 7) {
    throw new Error('Unsupported settings');
  }
  return { days, calendar, firstDay };
}

export function windowStart(today: string, { days, firstDay }: Preferences): string {
  if (days !== 7) return today;
  const current = date(today);
  return current.subtract({ days: (current.dayOfWeek - firstDay + 7) % 7 }).toString();
}

export function displayDate(iso: string, system: CalendarSystem): string {
  if (system === 'gregory') return iso;
  const day = date(iso.slice(0, 10)).withCalendar('persian');
  const month = String(day.month).padStart(2, '0');
  const number = String(day.day).padStart(2, '0');
  return day.year + '/' + month + '/' + number + iso.slice(10).replace('T', ' ');
}

export function parseDate(value: string, system: CalendarSystem, withTime = false): string {
  if (system === 'gregory') return value;
  const normalized = value.trim()
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  const fields = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{2}:\d{2}))?$/.exec(normalized);
  if (!fields || Boolean(fields[4]) !== withTime) {
    throw new Error('Enter a Persian date as ' + (withTime ? 'YYYY/MM/DD HH:mm' : 'YYYY/MM/DD') + '.');
  }
  const [, year, month, day, time] = fields;
  const persian = Temporal.PlainDate.from({
    calendar: 'persian', year: Number(year), month: Number(month), day: Number(day),
  }, { overflow: 'reject' });
  const iso = persian.withCalendar('iso8601').toString();
  return time ? Temporal.PlainDateTime.from(iso + 'T' + time).toString({ smallestUnit: 'minute' }) : iso;
}
