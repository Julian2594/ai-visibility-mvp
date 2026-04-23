# Dashboard Data

The signed-in dashboard at `/dashboard` now shows the same six-section client-facing report used on project and run detail pages.

## What it shows

- One main `AI Visibility Score`.
- `Search Intent Breakdown`.
- `Competitor Comparison`.
- `Recommendation Quality`.
- `Citation & Evidence Strength`.
- `Growth Opportunities`.
- Quick links to tracked projects and the latest saved run.

## Where the data comes from

- Project rows come from `projects`.
- The dashboard prefers `project_metrics_v3` for project-level reporting snapshots.
- If `project_metrics_v3` is unavailable, the dashboard falls back to `project_metrics` for compatibility.
- The featured report prefers the latest finalized `analysis_runs.summary_json` so the six-section report can use the stored V3 score breakdown when available.
- Hidden prompts, raw outputs, and internal prompt-system labels are not shown on normal client-facing pages.

## Methodology wording

- The client-facing note explains that scores are based on a consistent set of realistic customer searches across AI answer engines.
- Supporting diagnostic searches may surface growth opportunities, but they do not change the main AI Visibility Score.
- When available, the small methodology area can show `core prompt set version`, `evaluator version`, and `KPI schema version` in client-safe wording.

## States

- Loading still uses the route-specific skeleton in `app/(app)/dashboard/loading.tsx`.
- Query failures show an explicit dashboard error state instead of blank content.
- Users with projects but no completed runs see a “no completed report yet” state with links back to projects and runs.
