import { byId } from './controls';
import { element } from './grid';
import { describeChange, preview, type Change } from './changes';
import type { Plan, PlanningTask } from './scheduler';

const dialog = byId<HTMLDialogElement>('review');
const list = byId('changes');
const count = byId('selected-count');
const selected = new Set<Change>();

export function openReview(plan: Plan, tasks: PlanningTask[], zone: string): void {
  const changes = preview(plan, tasks, Date.now());
  list.replaceChildren();
  selected.clear();
  const updateCount = () => {
    count.textContent = selected.size + ' of ' + changes.length + ' selected';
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
    for (const line of describeChange(change, zone)) row.append(element('p', line));
    if (change.warnings.length) row.append(element('p', change.warnings.join(' · '), 'warning'));
    if (change.blocked) row.append(element('p', change.blocked, 'warning'));
    list.append(row);
  }
  if (!changes.length) list.append(element('p', 'No changes to apply.'));
  updateCount();
  dialog.showModal();
}
