# spa-from-readmes

Builds and updates Angular, React, Solid and Svelte apps from READMEs, using a coding agent.
Coming soon: dioxus and capacitor support.

## Commands

```bash
pnpm spa check  --dir examples/tasks
pnpm spa build  react --dir examples/tasks
pnpm spa update react --dir examples/tasks
pnpm spa drift  react --dir examples/tasks
pnpm spa review react --dir examples/tasks
```

`build` then starts the first built app and opens it in the browser; Ctrl+C stops it, and `--no-open` skips it.

## Style

Specs refer to a color token as `$danger`. The tool writes `src/theme.css` with `--color-*`, `--font-*`,
`--space-unit` and `--radius` variables, so changing a value needs `update` but no agent run. After renaming a token,
check the app for the old variable: code can use a token no spec mentions.

## Performance

`--performance`, or `"performance": true` in the config, adds rules about leaks, rendering and CPU use to every step
that runs. It does not rework code already built. `review` reports problems in a built app without editing, and
`review --fix` fixes them, then verifies. Both rely on the agent reading the code; nothing is measured.

`update` skips what has not changed. `--only TaskForm,ProjectList` also runs those specs again, and `--all` runs
every spec against the existing code. Use `app` for the shared setup.

Each built app gets a README on how to run it locally. Delete its first line to keep your own edits.

Without a framework, every framework in `spa.config.json` runs. `--agent claude|codex|custom` overrides the config.
For `custom`, set `"customCommand": ["program", "arg"]`; the prompt arrives on standard input. The tool cannot limit
what a custom agent does. The Codex flags have not been run against a real Codex install.

## Layout

| Path | Holds |
| --- | --- |
| `spec/app.md` | Purpose, layout, styling, shared data settings |
| `spec/style.md` | Optional: `## Mode`, `## Colors` (token, light, dark), `## Typography`, `## Spacing` |
| `spec/entities/` | `## Fields`, `## Operations`; header `key` (default `id`) |
| `spec/storage/` | Custom storage; header `code` for hand-written files |
| `spec/stores/` | `## State`, `## Actions`, `## Cache` |
| `spec/views/` | `## Fields`, `## Params`, `## Slice`, `## Cache` |
| `spec/components/`, `spec/pages/` | `## Behavior`, or header `pattern`: `collection`, `detail`, `form` |
| `spec/pages/` | Header `route`; optional `## Load` |
| `spec/frameworks/<name>.md` | Notes for one framework |

`## Cache` takes `duration` (seconds, or `forever`) and `storage` (`none`, `localstorage`, `indexeddb`,
`preferences`, or a custom storage name).

## Loading a page's data

```markdown
## Load
- `task`: tasksStore, with id from :id
- `open`: OpenTasks, with project from ?project
```

`:id` comes from the route's path and `?project` from the query string, which is optional. The source is a store or
view listed in `uses`. A store takes its entity's key; a view takes the names in its `## Params`.

## Dioxus

Dioxus builds a Rust web app. Install Rust, then `rustup target add wasm32-unknown-unknown` and
`cargo install dioxus-cli --version 0.7.11 --locked`. Steps are checked with `cargo check`, and the first build takes
longer than the other targets. A storage `code` header can list one file per language. `preferences` storage is not
available.

## Example

`examples/tasks` is a task manager. Its backend is `db.json`:

```bash
npx json-server examples/tasks/db.json --port 3001
```

Generated apps under `examples/*/apps/` are not committed.
