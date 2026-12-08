---
type: page
name: TaskPage
route: /tasks/:id
uses: [TaskDetail, TaskForm, tasksStore]
---

## Load
- `task`: tasksStore, with id from :id

## Behavior
- Shows the task found by `id`, with a button that switches to the form.
- An unknown `id` shows "Task not found".
