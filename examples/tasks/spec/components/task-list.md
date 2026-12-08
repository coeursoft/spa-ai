---
type: component
name: TaskList
pattern: collection
view: OpenTasks
---

## Show
- `title`, `due`, `project.name`

## Behavior
- Each row has a checkbox that marks the task done.
- A row whose `due` is before today is shown in `$danger`.
