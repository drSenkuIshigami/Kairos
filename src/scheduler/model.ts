import type { Task } from '@super-productivity/plugin-api';

export const MINUTE = 60_000;
export type Policy = 'MUST_INCLUDE' | 'EXCLUDE' | 'CAN_INCLUDE';
export type Mode = 'realistic' | 'optimistic';

// The published plugin type predates these optional Metis fields.
export interface PlanningTask extends Task {
  modified?: number;
  priority?: 1 | 2 | 3 | 'low' | 'medium' | 'high' | null;
  dueDay?: string | null;
  dueWithTime?: number | null;
  deadlineDay?: string | null;
  deadlineWithTime?: number | null;
  wontDoOn?: number;
  remindAt?: number | null;
}

export interface Window {
  start: string;
  end: string;
}

export interface Interval {
  start: number;
  end: number;
}

export interface PlanInput {
  tasks: readonly PlanningTask[];
  startDay: string;
  timeZone: string;
  days?: number;
  now?: number;
  mode?: Mode;
  projectIds?: readonly string[];
  taskIds?: readonly string[];
  tagOrder?: readonly string[];
  projectPolicies?: Readonly<Record<string, Policy>>;
  tagPolicies?: Readonly<Record<string, Policy>>;
  taskPolicies?: Readonly<Record<string, Policy>>;
  deepWorkIds?: readonly string[];
  blackout?: readonly Window[];
  context?: readonly Window[];
  deepWorkMinutes?: number;
  interruptionFraction?: number;
  recoveryAfterMinutes?: number;
  recoveryMinutes?: number;
  history?: readonly PlanningTask[];
  pinned?: ReadonlyMap<string, Interval>;
}

export interface Block extends Interval {
  taskId: string;
  kind: 'anchor' | 'draft';
  policy: Policy;
  score: number;
  recoveryUntil?: number;
  pinned?: boolean;
  remindAt?: number | null;
}

export interface Diagnostic {
  code: 'OVER_CAPACITY' | 'DEADLINE_AT_RISK' | 'DEEP_WORK_CAP_REACHED' |
    'UNESTIMATED_TASKS_FOUND' | 'ANCHOR_OVERLAP' | 'BLACKOUT_CONFLICT' |
    'CONTEXT_CONFLICT';
  taskId: string;
  otherTaskId?: string;
}

export interface Plan {
  horizon: Interval;
  blocks: Block[];
  blackout: Interval[];
  context: Interval[];
  unscheduled: string[];
  diagnostics: Diagnostic[];
}

export function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}
