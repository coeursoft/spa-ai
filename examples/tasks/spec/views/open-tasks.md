---
type: view
name: OpenTasks
uses: [tasksStore]
---

## Slice
- where: `done` is false
- sort: `due`, soonest first, tasks without a date last

## Fields
- `id`, `title`, `done`, `project`, `due`: from Task
