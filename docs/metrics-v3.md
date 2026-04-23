# Metrics V3

`database/010_project_metrics_v3.sql` adds a versioned project reporting layer for the Full V3 rollout without changing the current `project_metrics` view that the dashboard still uses today.

## Views

- `project_metrics` remains untouched during the cutover so existing dashboard and workspace queries keep working.
- `project_metrics_v2` snapshots the legacy project rollup logic from `analysis_items`.
- `project_metrics_v3` is the new Full V3 project-level reporting view.

## Core-only score rule

`project_metrics_v3` makes the main score rule explicit in SQL:

- `AI Visibility Score` is the client-facing name for `visibility_score`.
- The score only reads rows where `counts_toward_visibility_score = true`.
- The score only reads rows where `prompt_set_key = 'core'` or `prompt_role = 'core'`.
- Diagnostic and exploratory rows can still feed the other five report sections, but they must not change the main score.

The view also exposes the legacy compatibility aliases that current product surfaces expect:

- `mention_rate`
- `average_rank`
- `citation_rate`
- `competitor_share`
- `visibility_score`

Those aliases now point at the same core-only scoring subset inside `project_metrics_v3`.

## Section fields

`project_metrics_v3` returns one row per project and includes fields useful for the six approved client-facing report sections:

- `ai_visibility_score`, `visibility_score`, `mention_rate`, `average_rank`, `citation_rate`, `competitor_share`
- `search_intent_breakdown`
- `competitor_comparison`
- `recommendation_quality`
- `citation_evidence_strength`
- `growth_opportunities`

It also exposes rollout and audit helpers such as:

- `latest_run_id`
- `latest_run_at`
- `metrics_source`
- `visibility_score_scope`
- `core_prompt_count`
- `visibility_scored_prompt_count`
- `diagnostic_prompt_count`
- `exploratory_prompt_count`

## Rollout behavior

`project_metrics_v3` prefers `prompt_run_results` for the latest completed run when those V3 fact rows exist.

If a latest completed run does not have `prompt_run_results` yet, the view falls back to `analysis_items` for compatibility with legacy runs. That fallback still applies the same core-only score isolation rule using the backfilled `analysis_items.prompt_set_key` and `analysis_items.counts_toward_visibility_score` fields.

The view does not merge `prompt_run_results` and `analysis_items` within the same run. Once V3 fact rows exist for a run, those rows become the reporting source for that run.

## Manual Supabase verification

This repo does not currently include a dedicated SQL test harness for these project reporting views, so manual Supabase verification is still required after applying the migration.

Recommended checks:

1. Query `project_metrics_v3` for a project with a completed run and note `ai_visibility_score`, `visibility_score`, `mention_rate`, `average_rank`, and `citation_rate`.
2. Recompute the score manually from only the latest run rows where `counts_toward_visibility_score = true` and `prompt_set_key = 'core'` or `prompt_role = 'core'`. Confirm the result matches `project_metrics_v3.visibility_score`.
3. Add or inspect diagnostic and exploratory rows for that same run. Confirm `search_intent_breakdown`, `competitor_comparison`, `recommendation_quality`, `citation_evidence_strength`, or `growth_opportunities` can change while `ai_visibility_score` and `visibility_score` do not.
4. Confirm a legacy run without `prompt_run_results` still returns metrics through the `analysis_items` fallback.

Example verification query:

```sql
select
  project_id,
  latest_run_id,
  metrics_source,
  visibility_score_scope,
  ai_visibility_score,
  visibility_score,
  mention_rate,
  average_rank,
  citation_rate,
  competitor_share
from public.project_metrics_v3
where project_id = '<project-id>';
```

Core-only spot check:

```sql
select
  prompt_set_key,
  prompt_role,
  counts_toward_visibility_score,
  target_mentioned,
  target_rank_position,
  citation_count
from public.prompt_run_results
where analysis_run_id = '<latest-run-id>'
order by created_at;
```
