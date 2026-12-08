---
type: entity
name: Project
---

## Fields
- `id`: string, read-only
- `name`: string, required, label "Name"

## Operations
- `list()`: GET /projects, returns list of Project
- `create(values)`: POST /projects, returns Project
- `update(id, changes)`: PATCH /projects/{id}, returns Project
- `delete(id)`: DELETE /projects/{id}
