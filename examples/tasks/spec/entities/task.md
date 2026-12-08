---
type: entity
name: Task
uses: [Project]
---

## Fields
- `id`: string, read-only
- `title`: string, required, label "Title"
- `done`: boolean, default false, label "Done"
- `project`: Project, required, stored as the project's key, shown as `name`
- `due`: date, optional, label "Due"

## Operations
- `list()`: GET /tasks, returns list of Task
- `get(id)`: GET /tasks/{id}, returns Task
- `create(values)`: POST /tasks, returns Task
- `update(id, changes)`: PATCH /tasks/{id}, returns Task
- `delete(id)`: DELETE /tasks/{id}
