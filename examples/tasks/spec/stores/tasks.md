---
type: store
name: tasksStore
uses: [Task]
---

## State
- `items`: list of Task, starts empty
- `status`: idle, loading, ready or error

## Actions
- `load()`: calls Task.list
- `create(values)`: calls Task.create
- `update(id, changes)`: calls Task.update, shows the change at once and undoes it on failure
- `remove(id)`: calls Task.delete

## Cache
- duration: 600
- storage: indexeddb
