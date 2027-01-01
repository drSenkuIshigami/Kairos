import type { PluginAPI as HostApi } from '@super-productivity/plugin-api';
import { advise, type Advice } from './advisor';
import { displayDate, parseDate, readPreferences, windowStart, type CalendarSystem } from './preferences';
import { openReview } from './review';
import { byId, defaultChoices, planInput, renderControls, type Choices } from './controls';
import { localTime, pinnedInterval, reminderAt, toInstant, type Reminder } from './draft';
import { element, renderGrid } from './grid';
import { schedule, type Block, type Plan, type PlanInput, type PlanningTask } from './scheduler';
import { MINUTE, type Interval } from './scheduler/model';

declare const PluginAPI: HostApi & {
  kairosLocalAdvice?: (input: { system: string; prompt: string }) => Promise<string>;
};

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const status = byId('status');
const warning = byId('warning');
const days = byId<HTMLInputElement>('days');
const system = byId<HTMLSelectElement>('system');
const firstDay = byId<HTMLSelectElement>('first-day');
const save = byId<HTMLButtonElement>('save');
const start = byId<HTMLInputElement>('start');
const editor = byId('editor');
const when = byId<HTMLInputElement>('when');
const duration = byId<HTMLInputElement>('duration');
const reminder = byId<HTMLSelectElement>('reminder');
const custom = byId<HTMLInputElement>('custom');
const ask = byId<HTMLButtonElement>('ask');
const pins = new Map<string, Interval>();
const reminders = new Map<string, Reminder>();
const estimates = new Map<string, number>();
let tasks: PlanningTask[] = [];
let history: PlanningTask[] = [];
let choices: Choices;
let plan: Plan;
let input: PlanInput;
let selected: string | undefined;
let generation = 0;

function preferences() {
  return { days: Number(days.value), calendar: system.value as CalendarSystem, firstDay: Number(firstDay.value) };
}

function setDate(field: HTMLInputElement, iso: string) {
  const { calendar } = preferences();
  const timed = field !== start;
  field.type = calendar === 'persian' ? 'text' : timed ? 'datetime-local' : 'date';
  field.placeholder = calendar === 'persian' ? (timed ? 'YYYY/MM/DD HH:mm' : 'YYYY/MM/DD') : '';
  field.value = displayDate(iso, calendar);
}

function resetStart() {
  const today = localTime(Date.now(), zone).slice(0, 10);
  setDate(start, windowStart(today, preferences()));
}

const title = (id: string) => tasks.find(t => t.id === id)?.title || 'Untitled task';
const reminderFor = (block: Block): Reminder =>
  reminders.get(block.taskId) ?? tasks.find(t => t.id === block.taskId)?.remindAt ?? 'none';

function showAdvice(advice: Advice) {
  byId('summary').textContent = advice.summary;
  const citations = byId('citations');
  citations.replaceChildren();
  for (const card of advice.citations) {
    const link = element('a', card.source + ' · ' + card.topic);
    link.href = card.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const line = element('p');
    line.append(link, document.createTextNode(' — ' + card.caveat));
    citations.append(line);
  }
  const suggestions = byId('suggestions');
  suggestions.replaceChildren();
  for (const suggestion of advice.suggestions) {
    const row = element('div', '', 'result');
    const use = element('button', 'Use in draft');
    use.onclick = () => {
      estimates.set(suggestion.taskId, suggestion.minutes * MINUTE);
      replan();
    };
    row.append(element('span', title(suggestion.taskId) + ' · ' + suggestion.minutes + ' min'), use);
    suggestions.append(row);
  }
}

async function explain(local: boolean) {
  const current = ++generation;
  const estimateTitles = new Map<string, string>();
  if (local) {
    for (const box of document.querySelectorAll<HTMLInputElement>('#pending input:checked')) {
      estimateTitles.set(box.value, title(box.value));
    }
    ask.disabled = true;
    byId('summary').textContent = 'Checking local AI…';
  }
  const result = await advise(plan, local ? {
    model: { provider: 'metis', complete: input => PluginAPI.kairosLocalAdvice!(input) },
    estimateTitles,
  } : {});
  if (generation !== current) return;
  showAdvice(result);
  ask.disabled = false;
  if (local && result.source === 'offline') {
    byId('summary').textContent += ' Local AI unavailable. Check Metis Settings → General.';
  }
}

function showEditor(block: Block | undefined) {
  editor.hidden = !block;
  if (!block) return;
  const fixed = block.kind === 'anchor';
  byId('task-name').textContent = title(block.taskId) + (fixed ? ' · Fixed' : block.pinned ? ' · Pinned' : '');
  setDate(when, localTime(block.start, zone));
  duration.value = String(Math.max(1, Math.round((block.end - block.start) / MINUTE)));
  when.disabled = duration.disabled = fixed;
  byId('unpin').hidden = !block.pinned;
  const choice = reminderFor(block);
  reminder.value = typeof choice === 'number' ? 'custom' : choice;
  setDate(custom, localTime(typeof choice === 'number' ? choice : block.start, zone));
  byId('custom-label').hidden = reminder.value !== 'custom';
  const messages = plan.diagnostics.filter(d => d.taskId === block.taskId || d.otherTaskId === block.taskId);
  warning.textContent = messages.map(d => d.code.toLowerCase().replaceAll('_', ' ')).join(' · ');
  if (block.remindAt != null && block.remindAt < Date.now()) {
    warning.textContent += ' Reminder time has already passed.';
  }
}

function select(block: Block) {
  selected = block.taskId;
  showEditor(block);
  for (const node of document.querySelectorAll<HTMLElement>('.block')) {
    node.classList.toggle('active', node.dataset.task === selected);
  }
  editor.scrollIntoView({ block: 'nearest' });
}

function pin(block: Block, interval: Interval) {
  try {
    pins.set(block.taskId, pinnedInterval(input, interval.start, interval.end - interval.start));
    selected = block.taskId;
    replan();
  } catch (e) {
    select(block);
    warning.textContent = (e as Error).message;
  }
}

function replan() {
  const { calendar } = preferences();
  const review = byId<HTMLButtonElement>('review-button');
  review.disabled = true;
  const draftTasks = tasks.map(t => estimates.has(t.id) ? { ...t, timeEstimate: estimates.get(t.id)! } : t);
  try {
    const startDay = parseDate(start.value, calendar);
    input = { ...planInput(draftTasks, history, choices, zone, Date.now(), startDay), pinned: pins };
    plan = schedule(input);
    for (const block of plan.blocks) {
      block.remindAt = reminderAt(block.start, reminderFor(block));
    }
  } catch (e) {
    status.textContent = (e as Error).message;
    return;
  }
  status.textContent = '';
  review.disabled = false;
  byId('range').textContent = displayDate(input.startDay, calendar) + ' · ' + input.days + ' days · ' + zone;
  renderGrid(byId('calendar'), input, plan, {
    title, select, edit: pin, warn: message => { status.textContent = message; },
    reminder: block => block.remindAt ?? null,
  }, calendar, selected);
  showEditor(plan.blocks.find(b => b.taskId === selected));
  const pending = byId('pending');
  pending.replaceChildren();
  byId('unplaced').hidden = !plan.unscheduled.length;
  for (const id of plan.unscheduled) {
    const row = element('div', '', 'result');
    row.append(element('span', title(id)));
    if (plan.diagnostics.some(d => d.taskId === id && d.code === 'UNESTIMATED_TASKS_FOUND')) {
      const label = element('label', 'Ask AI for an estimate');
      const include = element('input');
      include.type = 'checkbox';
      include.value = id;
      label.prepend(include);
      row.append(label);
    } else row.append(element('span', 'No suitable slot'));
    pending.append(row);
  }
  ask.hidden = !PluginAPI.kairosLocalAdvice || !plan.diagnostics.length;
  void explain(false);
}

reminder.onchange = () => { byId('custom-label').hidden = reminder.value !== 'custom'; };
byId('edit').onsubmit = event => {
  event.preventDefault();
  const block = plan.blocks.find(b => b.taskId === selected);
  if (!block) return;
  try {
    const { calendar } = preferences();
    const time = block.kind === 'anchor' ? block.start : toInstant(parseDate(when.value, calendar, true), zone);
    const choice = reminder.value === 'custom'
      ? toInstant(parseDate(custom.value, calendar, true), zone)
      : reminder.value as Reminder;
    const alarm = reminderAt(time, choice);
    if (alarm !== null && alarm > time) throw new Error('Choose a reminder at or before the start.');
    if (block.kind !== 'anchor' && (time !== block.start ||
        Number(duration.value) !== Math.round((block.end - block.start) / MINUTE))) {
      pins.set(block.taskId, pinnedInterval(input, time, Number(duration.value) * MINUTE));
    }
    reminders.set(block.taskId, choice);
    replan();
  } catch (e) {
    warning.textContent = (e as Error).message;
  }
};
byId('unpin').onclick = () => {
  if (selected) pins.delete(selected);
  replan();
};
ask.onclick = () => void explain(true);
byId('replan').onclick = replan;
byId('review-button').onclick = () => openReview(plan, tasks, zone, preferences().calendar, PluginAPI, () => void load());
days.oninput = () => { byId('count').textContent = days.value; };
start.onchange = byId('mode').onchange = replan;
function alignWindow() {
  resetStart();
  replan();
}
days.onchange = alignWindow;
firstDay.onchange = () => {
  if (Number(days.value) === 7) alignWindow();
};
system.onchange = () => {
  setDate(start, input.startDay);
  replan();
};
byId('settings').onsubmit = async event => {
  event.preventDefault();
  save.disabled = true;
  try {
    await PluginAPI.persistDataSynced(JSON.stringify({ version: 2, ...preferences() }));
    status.textContent = 'Planning settings saved.';
  } catch {
    status.textContent = 'Could not save settings. Try again.';
  } finally {
    save.disabled = false;
  }
};

async function load() {
  const refresh = byId<HTMLButtonElement>('refresh');
  refresh.disabled = true;
  byId<HTMLButtonElement>('review-button').disabled = true;
  status.textContent = 'Loading tasks…';
  try {
    const [raw, current, projects, tags, archived] = await Promise.all([
      choices ? null : PluginAPI.loadSyncedData(), PluginAPI.getTasks(), PluginAPI.getAllProjects(),
      PluginAPI.getAllTags(), PluginAPI.getArchivedTasks().catch(() => []),
    ]);
    if (!choices) {
      const settings = readPreferences(raw);
      days.value = String(settings.days);
      system.value = settings.calendar;
      firstDay.value = String(settings.firstDay);
      resetStart();
    }
    byId('count').textContent = days.value;
    tasks = current;
    const ids = new Set(tasks.map(t => t.id));
    history = [...tasks, ...archived.filter(t => !ids.has(t.id))];
    const active = projects.filter(p => !p.isArchived);
    choices ??= defaultChoices(active, tags);
    const tagIds = new Set(tags.map(tag => tag.id));
    choices.tagOrder = choices.tagOrder.filter(id => tagIds.has(id));
    for (const id of tagIds) if (!choices.tagOrder.includes(id)) choices.tagOrder.push(id);
    renderControls(active, tasks, tags, choices, replan);
    document.querySelector('main')!.hidden = false;
    replan();
  } catch {
    status.textContent = 'Could not read tasks or settings. Reload to try again.';
  } finally {
    refresh.disabled = false;
  }
}

byId('refresh').onclick = () => void load();
void load();
