# Manual tests: SPA from READMEs

Covers the tool with a real agent. Run from the repository root, with `json-server` serving
`examples/tasks/db.json` on port 3001.

| ID | Case | Last verified |
| --- | --- | --- |
| S1 | Build creates a working task app | never |
| S2 | Update changes only what the specs changed | never |
| S3 | Drift reports a difference without editing | never |
| S4 | Performance review reports without editing, and fixes on request | never |
| S5 | The style guide drives light and dark mode | never |
| S6 | Route params load a page's data | never |
| S7 | Dioxus builds the same task app | never |

## S1: Build creates a working task app

1. Run `pnpm spa build react --dir examples/tasks`. Expected: progress for each spec, with a step count, what the agent is doing as it happens, changed files, and no failure.
2. Expected: the app then opens in the browser, with open tasks listed soonest first, without "Book the dentist".
3. Add a task, mark one done, open one, add a project. Expected: each change shows without a reload.

4. Open `examples/tasks/apps/react/README.md` and follow it in a new terminal. Expected: the app and its backend start.

## S2: Update changes only what the specs changed

1. Copy `examples/tasks` outside the repository, make it a git repository, and commit the built app.
2. Change a color by hand in the app and commit.
3. Add `- Shows a count of open tasks above the list.` to `task-list.md` and run `update react`.
   Expected: only `TaskList` runs, the count appears and the hand-edited color remains.

4. Run `update react --only TaskForm`. Expected: only `TaskForm` runs, and the hand-edited color remains.

## S3: Drift reports a difference without editing

1. Remove the overdue red color from the code.
2. Run `drift react`. Expected: `TaskList` is reported and no file changes.

## S4: Performance review reports without editing, and fixes on request

1. In an app copied and committed as in S2, remove a cleanup from an effect by hand and commit.
2. Run `pnpm spa review react`. Expected: the missing cleanup is reported and no file changes.
3. Run `pnpm spa review react --fix`. Expected: the cleanup is restored, the app builds and behaves as before.

## S5: The style guide drives light and dark mode

1. In the app built in S1, switch the device between light and dark. Expected: the app follows it.
2. Use the header switch, then reload. Expected: the chosen mode stays.
3. Change `primary` in `spec/style.md` and run `pnpm spa update react --dir examples/tasks`.
   Expected: no agent runs, and the new color shows.

## S6: Route params load a page's data

1. In the app built in S1, open `/tasks/<id of a task>` directly and reload. Expected: that task shows.
2. Open `/tasks/nope`. Expected: "Task not found".
3. Open `/?project=<id of a project>`. Expected: only that project's open tasks. Remove the query. Expected: all.
4. Go from one task to another with the browser's back and forward. Expected: the shown task follows the address.

## S7: Dioxus builds the same task app

1. Run `pnpm spa build dioxus --dir examples/tasks`. Expected: every step passes and the app opens.
2. Repeat S1 step 3, S5 steps 1 and 2, and S6 in this app. Expected: the same results.
3. Open `examples/tasks/apps/dioxus/README.md` and follow it in a new terminal. Expected: the app starts.
4. Check `src/custom/session_copy.rs`. Expected: identical to the file in `examples/tasks/custom/`.
