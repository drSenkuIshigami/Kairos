import { byId } from './controls';
import { element } from './grid';
import { describeChange, preview, type Change } from './changes';
import { applyChange, type Outcome, type TaskHost } from './apply';
import type { CalendarSystem } from './preferences';
import type { Plan, PlanningTask } from './scheduler';

const dialog = byId<HTMLDialogElement>('review');
const list = byId('changes');
const count = byId('selected-count');
const apply = byId<HTMLButtonElement>('apply');
const close = byId<HTMLButtonElement>('close-review');

const messages: Record<Outcome, string> = {
  applied: 'Applied',
  conflict: 'Skipped. Task changed, is unavailable or the time has passed. Reload and review again.',
  failed: 'Could not verify this update. You can retry it.',
};

export function openReview(
  plan: Plan, tasks: PlanningTask[], zone: string, system: CalendarSystem, host: TaskHost, refresh: () => void,
): void {
  const changes = preview(plan, tasks, Date.now());
  const selected = new Set<Change>();
  const outcomes = new Map<Change, Outcome>();
  const rows = new Map<Change, HTMLElement>();
  let busy = false;
  list.replaceChildren();
  close.textContent = 'Cancel';
  apply.textContent = 'Confirm & Apply';
  apply.hidden = false;
  const updateCount = () => {
    count.textContent = selected.size + ' of ' + changes.length + ' selected';
    apply.disabled = !selected.size;
  };
  for (const change of changes) {
    const row = element('section', '', 'change');
    const label = element('label', change.before.title || 'Untitled task');
    const box = element('input');
    box.type = 'checkbox';
    box.disabled = !!change.blocked;
    box.checked = !change.blocked && !change.warnings.length;
    if (box.checked) selected.add(change);
    box.onchange = () => {
      if (box.checked) selected.add(change);
      else selected.delete(change);
      updateCount();
    };
    label.prepend(box);
    row.append(label);
    for (const line of describeChange(change, zone, system)) row.append(element('p', line));
    if (change.warnings.length) row.append(element('p', change.warnings.join(' · '), 'warning'));
    if (change.blocked) row.append(element('p', change.blocked, 'warning'));
    rows.set(change, row);
    list.append(row);
  }
  if (!changes.length) list.append(element('p', 'No changes to apply.'));
  updateCount();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => {
    if (outcomes.size) refresh();
  };
  apply.onclick = async () => {
    if (busy) return;
    const targets = outcomes.size
      ? [...outcomes].filter(([, value]) => value === 'failed').map(([change]) => change)
      : [...selected];
    if (!targets.length) return;
    busy = apply.disabled = close.disabled = true;
    for (const box of list.querySelectorAll('input')) box.disabled = true;
    for (const [index, change] of targets.entries()) {
      count.textContent = 'Checking ' + (index + 1) + ' of ' + targets.length;
      const result = await applyChange(host, change);
      outcomes.set(change, result);
      const row = rows.get(change)!;
      row.querySelector('.outcome')?.remove();
      row.append(element('p', messages[result], result === 'applied' ? 'outcome' : 'outcome warning'));
    }
    const results = [...outcomes.values()];
    const applied = results.filter(value => value === 'applied').length;
    const failed = results.filter(value => value === 'failed').length;
    count.textContent = applied + ' applied · ' + (results.length - applied - failed) + ' skipped · ' + failed + ' failed';
    apply.textContent = 'Retry failed';
    apply.hidden = !failed;
    close.textContent = 'Close';
    busy = apply.disabled = close.disabled = false;
  };
  dialog.showModal();
}
