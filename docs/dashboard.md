# Dashboard Data

The signed-in dashboard at `/dashboard` is a read-only overview page for the current user.

## What it shows

- The number of tracked projects.
- The latest run date from the newest stored analysis run.
- A project visibility table with visibility score, mention rate, average rank, citation rate, and competitor share.
- A recent runs list.
- A simple visibility trend based on recent finalized run summaries.

## Where the data comes from

- Project rows come from `projects`.
- Project-level metrics come from the `project_metrics` view.
- Recent runs and trend points come from `analysis_runs.summary_json`.
- Hidden prompt text is not shown on the dashboard.

## States

- Loading uses a route-specific skeleton in `app/(app)/dashboard/loading.tsx`.
- Query failures show dashboard error states instead of blank sections.
- New users with no projects or no runs see explicit empty states.
