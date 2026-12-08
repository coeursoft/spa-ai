# spa-from-readmes

Builds and updates Angular, React, Solid and Svelte apps from READMEs, using a coding agent.

## Commands

```bash
pnpm spa check  --dir examples/tasks
pnpm spa build  react --dir examples/tasks
pnpm spa update react --dir examples/tasks
pnpm spa drift  react --dir examples/tasks
```

`build` then starts the first built app and opens it in the browser; Ctrl+C stops it, and `--no-open` skips it.

Without a framework, every framework in `spa.config.json` runs. `--agent claude|codex|custom` overrides the config.
For `custom`, set `"customCommand": ["program", "arg"]`; the prompt arrives on standard input. The tool cannot limit
what a custom agent does. The Codex flags have not been run against a real Codex install.

## Layout

| Path | Holds |
| --- | --- |
| `spec/app.md` | Purpose, layout, styling, shared data settings |
| `spec/entities/` | `## Fields`, `## Operations`; header `key` (default `id`) |
| `spec/storage/` | Custom storage; header `code` for hand-written files |
| `spec/stores/` | `## State`, `## Actions`, `## Cache` |
| `spec/views/` | `## Fields`, `## Params`, `## Slice`, `## Cache` |
| `spec/components/`, `spec/pages/` | `## Behavior`, or header `pattern`: `collection`, `detail`, `form` |
| `spec/frameworks/<name>.md` | Notes for one framework |

`## Cache` takes `duration` (seconds, or `forever`) and `storage` (`none`, `localstorage`, `indexeddb`,
`preferences`, or a custom storage name).

## Example

`examples/tasks` is a task manager. Its backend is `db.json`:

```bash
npx json-server examples/tasks/db.json --port 3001
```

Generated apps under `examples/*/apps/` are not committed.
