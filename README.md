# Kairos for Metis and Super Productivity

Turn your task list into a two- to seven-day timetable. Kairos works around fixed appointments and protected hours. You can move a block, review the proposed changes and decide which tasks to update.

[Website](https://drsenkuishigami.github.io/Kairos/) · [Download v0.4.0](https://github.com/drSenkuIshigami/Kairos/releases/download/v0.4.0/plugin.zip) · [SHA-256](https://github.com/drSenkuIshigami/Kairos/releases/download/v0.4.0/plugin.zip.sha256) · [Research and limitations](docs/references.md)

![Kairos planning a five-day sample project in Metis](docs/timetable.png)

## Install

1. Download [plugin.zip](https://github.com/drSenkuIshigami/Kairos/releases/download/v0.4.0/plugin.zip) and keep it zipped.
2. Open **Settings → Plugins → Community → Install from file** in Metis or Super Productivity 20.3.2 or later. Select the ZIP and review the permission prompt.
3. Enable **Kairos** and open it from the menu or header. Install the ZIP separately on each device.
4. Start with a sample project. Choose a planning window and work hours, then select **Review changes**. Use **Cancel** to leave all tasks unchanged.

The package was tested in Metis on Windows. Super Productivity and mobile compatibility still need device testing. The optional local AI connection requires a Metis Windows build with **Local AI for Kairos**. Offline planning works without a model.

For an update, install the newer ZIP with the same plugin ID. See [plugin installation and permissions](https://super-productivity.com/docs/how-to/manage-plugins/).

## Build from source

Use Node.js 24 and npm. Run these commands in the repository root.

```sh
npm ci
npm run typecheck
npm run build
npm test
```

The build produces `plugin.zip` and `plugin.zip.sha256`. Verify the ZIP with `Get-FileHash .\plugin.zip -Algorithm SHA256` in PowerShell and compare the result with the checksum. The release includes [third-party notices](THIRD-PARTY-NOTICES.txt).

The archive contains the manifest, host script, self-contained iframe and icon at its root. The tests inspect the built package and exercise the header button with a simulated host.

## Data and compatibility

Kairos reads tasks, archived tasks, projects and tags. It saves the day count, calendar and first weekday through the host's synchronized plugin storage. These preferences can follow the user's sync settings. Drafts and other controls live in memory and reset when the view closes. Kairos requests task updates for confirmed changes. It has no direct HTTP or native execution permissions. A failed initial read leaves editing disabled to protect existing settings.

The host supplies tasks, projects and tags. The add-on uses optional Metis fields for priorities and deadlines when present. The local model receives a compact summary and evidence cards. It receives task titles only when you explicitly request estimates for them.

## Using the timetable

- Choose a start date, horizon and planning mode. Select projects and individual tasks. Use the task list to mark deep work and override project or tag scheduling rules. Drag tags to reorder them or use the arrow buttons.
- Choose Gregorian or Persian (Jalali) dates and a first weekday under **Planning window**, then select **Save settings**. A seven-day plan opens on the first day of the current week. Shorter plans start today. You can choose another start date for either. Enter Persian dates as YYYY/MM/DD and add HH:mm for timed entries. Kairos converts dates to ISO for scheduling.
- Edit protected time and work hours under **Daily windows**. Fixed appointments remain visible even outside the selected projects. Drag draft blocks to another time or day. Resize from the bottom edge. Both operations pin the block and replan other tasks around it.
- Select a block to enter a start time or duration directly. A pin can cross protected time or work-hour limits with a warning. Use **Unpin** to let the scheduler place it again. Fixed appointments can only be edited for draft reminders.
- Choose a reminder at the start, 15 minutes early or at a custom time. Relative reminders follow the draft. Custom times stay fixed. The timetable keeps reminder changes in the draft until confirmation.
- Offline advice appears automatically. **Ask local AI** is optional. To request an estimate, select a missing task under **Unscheduled** before asking. **Use in draft** changes only the current plan.

## Applying a draft

Open **Review changes** to see each task's current and proposed schedule, estimate and reminder. Exclude any rows you want to keep unchanged. Changes with warnings start unchecked. Expired times are blocked. **Cancel** closes the preview without writing anything.

**Confirm & Apply** checks each selected task against its original state, writes only changed scheduling fields and verifies the result. Timed starts replace all-day dates. A resized task's total estimate includes time already tracked. Kairos skips conflicts and shows the result for each task. The operation is sequential, so earlier successes remain if a later update fails. **Retry failed** checks only failed rows, including whether a previous write already succeeded. Close the review to reload tasks.

![Reviewing selected changes before applying them](docs/review.png)

## Deterministic scheduler

Import `schedule` from `src/scheduler`. It returns a draft with timed anchors, proposed blocks, recovery intervals, unscheduled task IDs and diagnostics. It reads no clock, makes no network requests and never writes tasks. The timetable passes the planning date, current time and device time zone explicitly.

```ts
import { schedule } from './src/scheduler';

const draft = schedule({
  tasks: await PluginAPI.getTasks(),
  history: await PluginAPI.getArchivedTasks(),
  startDay: '2027-01-11',
  timeZone: 'Europe/Berlin',
  days: 5,
  projectIds: ['project-1'],
  taskIds: ['extra-task'],
  projectPolicies: { 'project-1': 'MUST_INCLUDE' },
  tagOrder: ['urgent', 'focus'],
  deepWorkIds: ['task-1'],
});
```

- Supply the full flat task list so existing timed appointments can reserve time outside the selection. Omit both selection lists to plan all tasks. Selecting a parent includes its leaves. Completed and declined leaves are skipped. Broken hierarchies fail explicitly.
- The horizon is 2–7 local calendar days, defaulting to seven. Pass `now` in Unix milliseconds to skip elapsed time. Repeating masks use local `HH:mm` and can cross midnight. Defaults are a blackout from 23:00 to 07:00 and a context window from 09:00 to 17:00.
- A task override takes precedence over ranked tags and project rules. Unclassified tasks default to `EXCLUDE`. The allocator first reserves anchors, then places `MUST_INCLUDE` inside context, `EXCLUDE` outside it and `CAN_INCLUDE` in either. Each draft occupies one uninterrupted block within a day. The allocator uses the first feasible slot and does not backtrack.
- Within each policy, the score adds numeric priority (0–3), the highest normalized tag rank (0–1), deadline urgency (0–4) and one point for an overdue scheduled day. Ties use earliest deadline then task ID. A parent deadline also constrains its children. Drafts that finish late receive a warning.
- Estimates and tracked time are milliseconds. Realistic mode scales the estimate by the project's completed-leaf ratio of total actual to total estimated time, clamped to 0.5–3, then subtracts time already spent. Daily totals take precedence over aggregate time. Without supplied history, the task list supplies history. For both live and archived samples, pass both sets in `history` without duplicates.
- Realistic mode reserves 25% of free context time, caps designated deep work at four hours per day and reserves 15 minutes after a proposed deep-work block of at least 90 minutes. These defaults are configurable. Optimistic mode uses raw remaining time and warns about cap overruns. Both modes protect blackouts and appointments.
- An untimed task with no estimate stays unscheduled. A timed task with no estimate reserves 30 minutes and gets a diagnostic. Conflicting anchors stay in place for review.

Run `npm run test:scheduler` for just the scheduler suite. The full `npm test` also checks the previously built package.

## Local advisor

The advisor is a standalone TypeScript module. It reads a draft without changing it. The [20 evidence cards](src/advisor/evidence.json) include source links, a takeaway and a limitation. Retrieval ranks cards by diagnostic match and returns up to three. The links cover empirical studies, reviews and design frameworks. These sources inform explanations, not the scheduler defaults.

```ts
import { advise } from './src/advisor';

const offline = await advise(draft);
const local = await advise(draft, {
  model: { provider: 'openai', model: 'kairos-test', port: 1234 },
  // Optional. Send only titles explicitly chosen for missing estimates.
  estimateTitles: new Map([['task-1', 'Draft a short agenda']]),
});
```

- The default is offline. No model call is needed for a draft without diagnostics. A refused request, timeout, malformed reply or invalid citation returns the offline explanation.
- The optional adapter supports an OpenAI-compatible server on port 1234 or Ollama on port 11434. Both accept a custom port on IPv4 loopback only. Use a trusted local service. Requests omit credentials and reject redirects. A supplied transport is used exclusively.
- The model receives counts, duration totals, diagnostic codes and retrieved evidence. Task IDs, notes, project names and tags stay out of the request. Opt-in estimates can include up to three short titles. The input is capped at 3,000 UTF-8 bytes before chat formatting.
- The model selects a relevant evidence ID and can suggest whole minutes for unestimated tasks. Kairos assembles the explanation from the actual plan, reviewed text and the selected card's caveat. It discards free-form model prose. Estimates are suggestions only.
- On supported Metis Windows builds, open **Settings → General → Local AI for Kairos** and enable a model. Use **Ask local AI** in Kairos when the plan has a diagnostic. The dedicated host capability keeps the runtime and network access in Metis. Older builds use offline advice. The standalone adapter was tested with Qwen3.5-0.8B Q4_0 on llama.cpp.

Run `npm run test:advisor` for the focused advisor tests. They use simulated responses and require no inference server.

## Research and development

The [reference guide](docs/references.md) links each evidence card to its source and describes the limits of the research. The [Super Productivity plugin guide](https://github.com/super-productivity/super-productivity/blob/master/docs/plugin-development.md) documents the packaging and installation conventions.

## Milestones

1. Package the add-on and save the planning window.
2. Build and test a deterministic scheduler for nested tasks, time windows, priorities and capacity. Reserve existing appointments even when their projects are outside the selection.
3. Add optional local explanations using verified evidence cards. The scheduler must work without a model. Review the loopback host declaration and data-sharing disclosure before granting network access.
4. Add the editable timetable, pinning and reminders.
5. Preview changes and require explicit confirmation before updating tasks. Check for intervening edits and report partial writes.

Review each milestone before starting the next. Milestones 1–5 are implemented. Verify the final package in Metis with sample tasks before using it with live data.
