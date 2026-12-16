# GanttProject Web

A React and TypeScript rewrite of GanttProject for project scheduling, critical path analysis, resource load management, and PERT network visualization.

## Features

- **Interactive Gantt Chart**: Hierarchical task tree with expand/collapse, inline editing, drag-to-reschedule bars, drag-to-resize durations, visual dependency linking (FS, SS, FF, SF with lag and Strong/Rubber constraints), and synchronized multi-scale calendar timelines.
- **Critical Path Method (CPM)**: Automatic forward/backward pass scheduling, slack calculation, and critical path highlighting across Gantt and PERT views.
- **Resource Load Heatmap**: Manage team members, roles, daily rates, and vacation days off; view daily allocation percentages and overallocation alerts (>100%) alongside expandable task assignments.
- **PERT Network Diagram**: Topological dependency graph with pan/zoom, slack/duration metrics, and critical path edges.
- **Baselines & Filters**: Create and compare schedule baseline snapshots, filter tasks (incomplete, critical, due today, in progress, overdue), and configure custom task columns.
- **File Compatibility**: Import and export standard `.gan` XML project files, plus export schedules to `.csv` and `.ics` (iCalendar), with automatic `localStorage` persistence and Undo/Redo history.

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```