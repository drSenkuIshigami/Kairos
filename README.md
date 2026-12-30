# Kairos for Metis

Kairos is a standalone planning add-on for Metis. This first milestone packages the host entry point and a compact settings view. Choose a planning window from two to seven days. The default is seven days.

## Build and install

Use Node.js 24 and npm. Run these commands in the repository root.

```sh
npm ci
npm run typecheck
npm run build
npm test
```

The build produces `plugin.zip` and `plugin.zip.sha256`. Install the ZIP from **Settings → Plugins** in Metis. Enable Kairos and open it from the header or plugin menu. Select a different window, save and reopen the view to check persistence.

The archive contains the manifest, host script, self-contained iframe and icon at its root. The tests inspect the built package and exercise the header button with a simulated host.

## Data and compatibility

Kairos saves only a versioned day count through the host's synchronized plugin storage. The value can follow the user's sync settings. It requests no task access, network access or native execution. A failed read leaves editing disabled to protect existing settings.

The build uses the published `@super-productivity/plugin-api` types. Metis exposes more fields than the published package. Check the installed host contract before adding scheduling or model access.

## Milestones

1. Package the add-on and save the planning window.
2. Build and test a deterministic scheduler for nested tasks, time windows, priorities and capacity. Reserve existing appointments even when their projects are outside the selection.
3. Add optional local explanations using verified evidence cards. The scheduler must work without a model. Review the loopback host declaration and data-sharing disclosure before granting network access.
4. Add the editable timetable, pinning and reminders.
5. Preview changes and require explicit confirmation before updating tasks. Check for intervening edits and report partial writes.

Review each milestone before starting the next. The current build implements milestone 1.
