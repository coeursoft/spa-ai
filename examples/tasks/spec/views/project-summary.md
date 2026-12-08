---
type: view
name: ProjectSummary
uses: [projectsStore, tasksStore]
---

## Fields
- `id`, `name`: from Project
- `openCount`: number of tasks of the project that are not done
- `nextDue`: earliest `due` of those tasks, optional

## Cache
- duration: 60
