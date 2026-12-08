## Purpose
A task manager: tasks grouped into projects.

## Layout
A header with links to Tasks and Projects. Content below, one column on phones.

## Styling
Plain CSS, no UI library. Colors, type and spacing come from style.md.

## Data
- Base URL: from the VITE_API_URL environment variable, default http://localhost:3001
- JSON requests and responses. No authentication.
- On a failed request, show the error where the action happened and keep the user's input.
