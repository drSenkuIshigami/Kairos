import { calendar, coveredMs, merge, subtract } from './calendar';
import {
  compareId, MINUTE, overlaps, type Block, type Diagnostic, type Interval,
  type Plan, type PlanInput, type Policy,
} from './model';
import { calibration, extractLeaves, type Leaf } from './tasks';

export type { Plan, PlanInput, PlanningTask, Policy, Block, Diagnostic } from './model';

const phases: Policy[] = ['MUST_INCLUDE', 'EXCLUDE', 'CAN_INCLUDE'];

function limits(input: PlanInput) {
  if (input.mode !== undefined && input.mode !== 'realistic' && input.mode !== 'optimistic') {
    throw new RangeError('Unknown planning mode');
  }
  const realistic = input.mode !== 'optimistic';
  const deep = input.deepWorkMinutes ?? 240;
  const fraction = input.interruptionFraction ?? 0.25;
  const threshold = input.recoveryAfterMinutes ?? 90;
  const recovery = input.recoveryMinutes ?? 15;
  if (![deep, threshold, recovery].every(n => Number.isFinite(n) && n >= 0) ||
      !(fraction >= 0 && fraction <= 1)) throw new RangeError('Invalid planning limits');
  return {
    deep: deep * MINUTE,
    fraction: realistic ? fraction : 0,
    threshold: threshold * MINUTE,
    recovery: realistic ? recovery * MINUTE : 0,
    realistic,
  };
}

function makeDays(boundaries: number[], context: Interval[], busy: Interval[], start: number,
                  fraction: number) {
  return boundaries.slice(1).map((end, i) => {
    const day = { start: boundaries[i], end };
    const usable = { start: Math.max(start, day.start), end };
    const free = busy.reduce(subtract, usable.start < end ? [usable] : []);
    const available = free.reduce((ms, slot) => ms + coveredMs(slot, context), 0);
    return { day, free, workLeft: Math.floor(available * (1 - fraction)), deepUsed: 0 };
  });
}

function findSlot(free: Interval[], context: Interval[], policy: Policy,
                  duration: number, workLeft: number): Interval | undefined {
  const slots = policy === 'EXCLUDE' ? context.reduce(subtract, free) : free;
  for (const slot of slots) {
    if (slot.end - slot.start < duration) continue;
    // A flexible block can straddle a context boundary. Work usage is piecewise
    // linear, so only the slot start and boundary crossings need to be checked.
    const starts = [slot.start];
    if (policy !== 'EXCLUDE') {
      for (const zone of context) {
        if (!overlaps(slot, zone)) continue;
        starts.push(zone.start, zone.end, zone.start - duration, zone.end - duration);
      }
    }
    for (const start of starts.sort((a, b) => a - b)) {
      const block = { start, end: start + duration };
      if (start < slot.start || block.end > slot.end) continue;
      const inside = coveredMs(block, context);
      if (inside > workLeft || (policy === 'MUST_INCLUDE' && inside !== duration)) continue;
      return block;
    }
  }
  return undefined;
}

export function schedule(input: PlanInput): Plan {
  const { boundaries, horizon, blackout, context } = calendar(input);
  const rules = limits(input);
  const start = Math.max(horizon.start, input.now ?? horizon.start);
  if (!Number.isFinite(start)) throw new RangeError('Invalid planning start');
  const leaves = extractLeaves(input, start);
  const multiplier = calibration(input.history ?? input.tasks, start);
  const blocks: Block[] = [];
  const diagnostics: Diagnostic[] = [];
  const unscheduled: string[] = [];
  const report = (taskId: string, code: Diagnostic['code'], otherTaskId?: string) => {
    diagnostics.push({ taskId, code, ...(otherTaskId ? { otherTaskId } : {}) });
  };

  const anchors: { leaf: Leaf; block: Block }[] = [];
  const candidates: Leaf[] = [];
  for (const leaf of leaves) {
    const { task, score, policy, selected } = leaf;
    const { id, timeEstimate, timeSpent, dueWithTime } = task;
    if (!Number.isFinite(timeEstimate) || !Number.isFinite(timeSpent) ||
        timeEstimate < 0 || timeSpent < 0) throw new RangeError('Invalid task duration');
    const pin = selected && dueWithTime == null ? input.pinned?.get(id) : undefined;
    if (dueWithTime == null && !pin) {
      if (selected) candidates.push(leaf);
      continue;
    }
    // A fixed appointment reserves its full slot, even if partly tracked.
    const begin = pin?.start ?? dueWithTime!;
    const end = pin?.end ?? begin + (timeEstimate || 30 * MINUTE);
    if (!Number.isFinite(begin) || !Number.isFinite(end) || end <= begin) {
      throw new RangeError('Invalid fixed interval');
    }
    const block: Block = { taskId: id, kind: pin ? 'draft' : 'anchor', start: begin, end, score, policy };
    if (pin) {
      block.pinned = true;
      if (leaf.deep && end - begin >= rules.threshold && rules.recovery) {
        block.recoveryUntil = end + rules.recovery;
      }
    }
    if (!overlaps(block, horizon)) continue;
    if (!timeEstimate && !pin) report(id, 'UNESTIMATED_TASKS_FOUND');
    if (blackout.some(mask => overlaps(mask, block))) report(id, 'BLACKOUT_CONFLICT');
    if (selected && policy !== 'CAN_INCLUDE' &&
        coveredMs(block, context) !== (policy === 'MUST_INCLUDE' ? end - begin : 0)) {
      report(id, 'CONTEXT_CONFLICT');
    }
    if (end > leaf.deadline) report(id, 'DEADLINE_AT_RISK');
    for (const other of blocks) {
      if (overlaps({ start: other.start, end: other.recoveryUntil ?? other.end },
          { start: block.start, end: block.recoveryUntil ?? block.end })) {
        report(id, 'ANCHOR_OVERLAP', other.taskId);
      }
    }
    anchors.push({ leaf, block });
    blocks.push(block);
  }

  const busy = blocks.map(block => ({ start: block.start, end: block.recoveryUntil ?? block.end }));
  const days = makeDays(boundaries, context, merge([...blackout, ...busy]), start, rules.fraction);
  for (const day of days) {
    for (const { leaf, block } of anchors) {
      if (!leaf.deep) continue;
      const previous = day.deepUsed;
      day.deepUsed += coveredMs(day.day, [block]);
      if (previous <= rules.deep && day.deepUsed > rules.deep) {
        report(block.taskId, 'DEEP_WORK_CAP_REACHED');
      }
    }
  }

  for (const phase of phases) {
    for (const leaf of candidates.filter(item => item.policy === phase)) {
      const { task, policy, score, deadline, deep } = leaf;
      const { id, timeEstimate, timeSpent } = task;
      if (!timeEstimate) {
        report(id, 'UNESTIMATED_TASKS_FOUND');
        unscheduled.push(id);
        continue;
      }
      const factor = rules.realistic ? multiplier(task.projectId) : 1;
      const duration = Math.max(0, Math.ceil(timeEstimate * factor - timeSpent));
      if (!duration) continue;
      const recovery = deep && duration >= rules.threshold ? rules.recovery : 0;
      const required = duration + recovery;
      let placed = false;
      let capped = false;
      for (const day of days) {
        const slot = findSlot(day.free, context, policy, required, day.workLeft);
        if (!slot) continue;
        if (deep && day.deepUsed + duration > rules.deep) {
          capped = true;
          if (rules.realistic) continue;
          report(id, 'DEEP_WORK_CAP_REACHED');
        }
        const end = slot.start + duration;
        blocks.push({ taskId: id, kind: 'draft', start: slot.start, end, score, policy,
          ...(recovery ? { recoveryUntil: slot.end } : {}) });
        if (end > deadline) report(id, 'DEADLINE_AT_RISK');
        if (deep) day.deepUsed += duration;
        day.workLeft -= coveredMs(slot, context);
        day.free = subtract(day.free, slot);
        placed = true;
        break;
      }
      if (!placed) {
        unscheduled.push(id);
        report(id, 'OVER_CAPACITY');
        if (capped) report(id, 'DEEP_WORK_CAP_REACHED');
        if (Number.isFinite(deadline)) report(id, 'DEADLINE_AT_RISK');
      }
    }
  }
  blocks.sort((a, b) => a.start - b.start || compareId(a.taskId, b.taskId));
  return { horizon, blocks, blackout, context, unscheduled, diagnostics };
}
