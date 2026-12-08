---
type: store
name: projectsStore
uses: [Project]
---

## State
- `items`: list of Project, starts empty
- `status`: idle, loading, ready or error

## Actions
- `load()`: calls Project.list
- `create(values)`: calls Project.create
- `update(id, changes)`: calls Project.update
- `remove(id)`: calls Project.delete

## Cache
- duration: forever
- storage: sessionCopy
