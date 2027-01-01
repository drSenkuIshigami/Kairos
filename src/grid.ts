import { calendar } from './scheduler/calendar';
import { MINUTE, overlaps, type Block, type Interval, type Plan, type PlanInput } from './scheduler/model';
import type { CalendarSystem } from './preferences';
import { localTime, previewWarnings } from './draft';

const hour = 60 * MINUTE;
const scale = 64 / hour;
const step = 15 * MINUTE;
const pixel = (ms: number) => ms * scale + 'px';

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, text = '', className = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

interface GridActions {
  title: (id: string) => string;
  select: (block: Block) => void;
  edit: (block: Block, interval: Interval) => void;
  warn: (message: string) => void;
  reminder: (block: Block) => number | null;
}

function drag(
  node: HTMLElement, block: Block, columns: HTMLElement[], days: Interval[],
  plan: Plan, actions: GridActions,
) {
  node.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const resize = (event.target as HTMLElement).classList.contains('resize');
    const source = node.parentElement!;
    const initial = source.getBoundingClientRect();
    const top = node.offsetTop;
    const origin = days[columns.indexOf(source)];
    const length = block.end - block.start;
    let candidate: Interval | undefined;
    let moving = false;
    node.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => {
      if (!moving && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5) return;
      moving = true;
      node.classList.add('moving');
      const index = resize ? columns.indexOf(source) : columns.findIndex(column => {
        const bounds = column.getBoundingClientRect();
        return e.clientX >= bounds.left && e.clientX < bounds.right;
      });
      const day = days[index];
      if (!day) {
        candidate = undefined;
        actions.warn('Move the block inside the timetable.');
        return;
      }
      const delta = Math.round((e.clientY - event.clientY + initial.top -
        source.getBoundingClientRect().top) / scale / step) * step;
      const start = resize ? block.start : day.start + block.start - origin.start + delta;
      const end = resize ? block.end + delta : start + length;
      candidate = { start, end };
      const bounds = columns[index].getBoundingClientRect();
      node.style.transform = `translate(${bounds.left - source.getBoundingClientRect().left}px, ${(start - day.start) * scale - top}px)`;
      node.style.height = pixel(Math.max(step, end - start));
      const warnings = previewWarnings(plan, block, candidate);
      if (start < day.start || end > day.end || end <= start) warnings.push('Outside this day');
      node.classList.toggle('conflict', warnings.length > 0);
      actions.warn(warnings.join(' · '));
    };
    const finish = (e: PointerEvent) => {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', finish);
      node.removeEventListener('pointercancel', finish);
      node.classList.remove('moving');
      node.style.transform = '';
      node.style.height = pixel(length);
      if (!moving) return;
      if (e.type === 'pointerup' && candidate) actions.edit(block, candidate);
      else actions.select(block);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', finish);
    node.addEventListener('pointercancel', finish);
  });
}

export function renderGrid(host: HTMLElement, input: PlanInput, plan: Plan,
                           actions: GridActions, system: CalendarSystem, selected?: string): void {
  const { boundaries } = calendar(input);
  const days = boundaries.slice(1).map((end, i) => ({ start: boundaries[i], end }));
  const grid = element('div', '', 'grid');
  grid.style.setProperty('--days', String(days.length));
  const headings = new Intl.DateTimeFormat(undefined, {
    calendar: system, timeZone: input.timeZone, weekday: 'short', month: 'short', day: 'numeric',
  });
  grid.append(element('div', '', 'day-title'));
  for (const day of days) grid.append(element('div', headings.format(day.start), 'day-title'));
  const axis = element('div', '', 'axis');
  grid.append(axis);
  const columns: HTMLElement[] = [];
  const maxHours = Math.max(...days.map(day => (day.end - day.start) / hour));
  for (let i = 0; i < maxHours; i++) {
    const tick = element('div', String(i).padStart(2, '0') + ':00', 'hour');
    tick.style.top = pixel(i * hour);
    axis.append(tick);
  }
  for (const day of days) {
    const col = element('div', '', 'day');
    col.dataset.day = localTime(day.start, input.timeZone).slice(0, 10);
    col.style.height = pixel(day.end - day.start);
    grid.append(col);
    columns.push(col);
    const place = (node: HTMLElement, interval: Interval) => {
      const start = Math.max(day.start, interval.start);
      const end = Math.min(day.end, interval.end);
      node.style.top = pixel(start - day.start);
      node.style.height = pixel(end - start);
      col.append(node);
    };
    for (const [type, intervals] of [['context', plan.context], ['protected', plan.blackout]] as const) {
      for (const interval of intervals) {
        if (overlaps(day, interval)) place(element('div', '', 'mask ' + type), interval);
      }
    }
    for (let t = day.start; t < day.end; t += hour) {
      const tick = element('div', '', 'hour');
      tick.style.top = pixel(t - day.start);
      if (day.end - day.start !== 24 * hour) tick.textContent = localTime(t, input.timeZone).slice(11);
      col.append(tick);
    }
    const blocks = plan.blocks.filter(b => overlaps(day, b));
    const lanes: number[] = [];
    const positions = blocks.map(b => {
      const index = lanes.findIndex(end => end <= b.start);
      if (index < 0) return lanes.push(b.end) - 1;
      lanes[index] = b.end;
      return index;
    });
    for (const [i, block] of blocks.entries()) {
      if (block.recoveryUntil) {
        const rest = { start: block.end, end: block.recoveryUntil };
        if (overlaps(day, rest)) place(element('div', '', 'mask recovery'), rest);
      }
      const fixed = block.kind === 'anchor';
      const node = element('div', '', 'block ' + (fixed ? 'fixed' : 'draft'));
      node.dataset.task = block.taskId;
      node.classList.toggle('active', block.taskId === selected);
      node.classList.toggle('conflict', plan.diagnostics.some(d =>
        d.taskId === block.taskId || d.otherTaskId === block.taskId));
      node.style.left = (100 * positions[i] / lanes.length) + '%';
      node.style.width = (100 / lanes.length) + '%';
      const title = actions.title(block.taskId);
      const time = localTime(block.start, input.timeZone).slice(11);
      const end = localTime(block.end, input.timeZone).slice(11);
      const state = fixed ? 'Fixed' : block.pinned ? 'Pinned' : 'Draft';
      const reminder = actions.reminder(block) === null ? '' : ' · Reminder';
      const button = element('button');
      button.type = 'button';
      button.title = `${title} · ${time}–${end} · ${state}${reminder}`;
      button.setAttribute('aria-label', button.title);
      button.append(element('strong', title), element('span', `${time}–${end} · ${state}${reminder}`));
      // Pointer capture retargets a tap to the block. Keyboard activation bubbles here too.
      node.onclick = () => actions.select(block);
      node.append(button);
      if (!fixed) {
        node.append(element('div', '', 'resize'));
        drag(node, block, columns, days, plan, actions);
      }
      place(node, block);
    }
  }
  const first = !host.firstChild;
  const top = host.scrollTop;
  const left = host.scrollLeft;
  host.replaceChildren(grid);
  host.scrollTop = first ? 6 * 64 : top;
  host.scrollLeft = left;
}
