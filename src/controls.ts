import type { Project, Tag } from '@super-productivity/plugin-api';
import type { PlanInput, PlanningTask, Policy, Window } from './scheduler/model';
import { element } from './grid';
import { moveTag } from './draft';

export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface Choices {
  projectIds: Set<string>;
  taskIds: Set<string>;
  deepWorkIds: Set<string>;
  tagOrder: string[];
  projectPolicies: Record<string, Policy>;
  tagPolicies: Record<string, Policy>;
  taskPolicies: Record<string, Policy>;
  blackout: Window[];
  context: Window[];
}

export function defaultChoices(projects: Project[], tags: Tag[]): Choices {
  return {
    projectIds: new Set(projects.map(p => p.id)), taskIds: new Set(), deepWorkIds: new Set(),
    tagOrder: tags.map(t => t.id), projectPolicies: Object.create(null),
    tagPolicies: Object.create(null), taskPolicies: Object.create(null),
    blackout: [{ start: '23:00', end: '07:00' }], context: [{ start: '09:00', end: '17:00' }],
  };
}

export function planInput(tasks: PlanningTask[], history: PlanningTask[], choices: Choices,
                          timeZone: string, now: number): PlanInput {
  return {
    ...choices, tasks, history, timeZone, now,
    startDay: byId<HTMLInputElement>('start').value,
    days: Number(byId<HTMLInputElement>('days').value),
    mode: byId<HTMLSelectElement>('mode').value as PlanInput['mode'],
    projectIds: [...choices.projectIds], taskIds: [...choices.taskIds],
    deepWorkIds: [...choices.deepWorkIds],
  };
}

function checkbox(label: string, id: string, selection: Set<string>, change: () => void) {
  const node = element('label');
  const box = element('input');
  box.type = 'checkbox';
  box.checked = selection.has(id);
  box.onchange = () => {
    if (box.checked) selection.add(id);
    else selection.delete(id);
    change();
  };
  node.append(box, document.createTextNode(label));
  return node;
}

function policy(title: string, id: string, policies: Record<string, Policy>, change: () => void) {
  const menu = element('select');
  menu.setAttribute('aria-label', 'Hours for ' + title);
  for (const [value, label] of [
    ['', 'Use default'], ['MUST_INCLUDE', 'During work hours'],
    ['EXCLUDE', 'Outside work hours'], ['CAN_INCLUDE', 'Any open time'],
  ]) menu.add(new Option(label, value));
  menu.value = policies[id] ?? '';
  menu.onchange = () => {
    if (menu.value) policies[id] = menu.value as Policy;
    else delete policies[id];
    change();
  };
  return menu;
}

function button(text: string, action: () => void) {
  const node = element('button', text);
  node.type = 'button';
  node.onclick = action;
  return node;
}

export function renderControls(projects: Project[], tasks: PlanningTask[], tags: Tag[],
                               choices: Choices, change: () => void): void {
  const projectList = byId('projects');
  const taskList = byId('tasks');
  const tagList = byId('tags');
  const search = byId<HTMLInputElement>('search');
  const renderTasks = () => {
    const query = search.value.trim().toLowerCase();
    taskList.replaceChildren();
    for (const task of tasks) {
      if (task.isDone || task.wontDoOn != null || !task.title.toLowerCase().includes(query)) continue;
      const row = element('div', '', 'row');
      const box = checkbox(task.title, task.id, choices.taskIds, change);
      if (task.projectId && choices.projectIds.has(task.projectId)) {
        const input = box.querySelector('input')!;
        input.checked = input.disabled = true;
        box.title = 'Included through its project';
      }
      row.append(box, checkbox('Deep work', task.id, choices.deepWorkIds, change),
        policy(task.title, task.id, choices.taskPolicies, change));
      taskList.append(row);
    }
    if (!taskList.firstChild) taskList.append(element('p', 'No matching open tasks.'));
  };
  search.oninput = renderTasks;
  projectList.replaceChildren();
  for (const project of projects) {
    const row = element('div', '', 'row');
    row.append(checkbox(project.title, project.id, choices.projectIds, () => {
      renderTasks();
      change();
    }), policy(project.title, project.id, choices.projectPolicies, change));
    projectList.append(row);
  }
  if (!projects.length) projectList.append(element('p', 'No active projects.'));
  renderTasks();
  const tagNames = new Map(tags.map(t => [t.id, t.title]));
  let dragged = '';
  const renderTags = () => {
    tagList.replaceChildren();
    const reorder = (id: string, index: number) => {
      choices.tagOrder = moveTag(choices.tagOrder, id, index);
      renderTags();
      change();
    };
    for (const [index, id] of choices.tagOrder.entries()) {
      const title = tagNames.get(id)!;
      const row = element('div', '', 'row');
      row.draggable = true;
      row.ondragstart = e => {
        dragged = id;
        e.dataTransfer?.setData('text/plain', String(index));
      };
      row.ondragover = e => { e.preventDefault(); row.classList.add('drop'); };
      row.ondragleave = () => row.classList.remove('drop');
      row.ondragend = () => { dragged = ''; row.classList.remove('drop'); };
      row.ondrop = e => {
        e.preventDefault();
        if (dragged) reorder(dragged, index);
        dragged = '';
      };
      const up = button('↑', () => reorder(id, index - 1));
      const down = button('↓', () => reorder(id, index + 1));
      up.disabled = index === 0;
      down.disabled = index === choices.tagOrder.length - 1;
      up.setAttribute('aria-label', 'Move ' + title + ' up');
      down.setAttribute('aria-label', 'Move ' + title + ' down');
      row.append(element('label', title), up, down, policy(title, id, choices.tagPolicies, change));
      tagList.append(row);
    }
    if (!tags.length) tagList.append(element('p', 'No tags available.'));
  };
  renderTags();

  const windows = byId('windows');
  const renderWindows = () => {
    windows.replaceChildren();
    for (const [title, masks] of [['Protected time', choices.blackout], ['Work hours', choices.context]] as const) {
      windows.append(element('h3', title));
      for (const [index, mask] of masks.entries()) {
        const row = element('div', '', 'window');
        for (const field of ['start', 'end'] as const) {
          const time = element('input');
          time.type = 'time';
          time.required = true;
          time.value = mask[field];
          time.setAttribute('aria-label', title + ' ' + field + ' ' + (index + 1));
          time.onchange = () => { mask[field] = time.value; change(); };
          row.append(time);
        }
        const remove = button('×', () => { masks.splice(index, 1); renderWindows(); change(); });
        remove.setAttribute('aria-label', 'Remove ' + title + ' ' + (index + 1));
        row.append(remove);
        windows.append(row);
      }
      windows.append(button('Add window', () => {
        masks.push({ start: '12:00', end: '13:00' });
        renderWindows();
        change();
      }));
    }
  };
  renderWindows();
}
