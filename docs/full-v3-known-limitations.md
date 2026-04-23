# Full V3 Known Limitations

This file tracks non-critical limitations that remain after the final
client-readiness review.

## Current limitations

- `project_metrics_v2` and `project_metrics_v3` still treat only
  `analysis_runs.status = 'completed'` as latest-run eligible inside the SQL
  views. The app's run and project detail pages already read
  `completed_with_errors` runs directly, but SQL consumers can still lag until
  a follow-up migration broadens those view filters.

- The six-section client report stays intentionally conservative when a V3 run
  summary is available: the visible section aggregates are still mostly derived
  from the core-scored run summary, even when diagnostic or exploratory prompts
  were also executed. Supporting prompts are persisted and auditable, but their
  client-facing impact is strongest in Growth Opportunities and admin/audit
  views rather than every client report section yet.

- Client-facing methodology details are assembled from
  `analysis_runs.kpi_schema_version` plus the first core `analysis_items` row
  for `prompt_set_version` and `evaluator_version`. The lineage is preserved in
  `rule_manifest_json`, `analysis_items`, and `prompt_run_results`, but there
  is not yet a dedicated top-level `analysis_runs.evaluator_version` column.

- Database migrations in this repo are still manual. Environments need the
  latest prompt-memory migrations applied before prompt lifecycle `active`
  status, prompt rollup uniqueness by `prompt_set_version`, and other Full V3
  admin behaviors can be trusted end to end.
