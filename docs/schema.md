# Database Schema

This document explains the database layer in plain English. The SQL lives in the `database/` folder and is meant to be run manually in Supabase. It is not applied automatically by the app.

Current migrations in the repo:

- `database/001_init.sql`
- `database/007_prompt_library_foundation.sql`
- `database/008_prompt_candidates_and_jobs.sql`
- `database/009_prompt_run_results_and_rollups.sql`
- `database/010_project_metrics_v3.sql`
- `database/011_prompt_library_active_status.sql`
- `database/012_prompt_rollup_prompt_set_version.sql`

## Shared behavior

- `pgcrypto` is enabled so the app can use `gen_random_uuid()` for primary keys.
- Every table has `created_at` and/or `updated_at` timestamps.
- A shared trigger function updates `updated_at` automatically whenever a row changes.
- Row Level Security (RLS) is enabled on every user-owned table.
- `projects` and `analysis_runs` are protected directly by `user_id`.
- `competitors` are protected through the owning project.
- `analysis_items` are protected through the owning analysis run.
- Internal prompt-memory tables are RLS-protected and only granted to `service_role`, so hidden prompts, prompt candidates, prompt execution memory, optimizer rollups, and related job data stay server-side.

## `profiles`

This table stores lightweight profile data for each signed-in user.

- `id` matches `auth.users.id`, so there is one profile row per auth user.
- `email` and `full_name` hold display information for the product UI.
- Deleting a Supabase auth user also deletes the profile row.

## `projects`

This table stores the main thing a customer wants to track.

- `user_id` ties the project to the signed-in owner.
- `target_type` limits projects to the four MVP types: website, service, product, or brand.
- `name`, `website_url`, `category`, `market`, `country`, and `description` describe the target.
- `aliases` is a JSON array for alternate names or spellings that may appear in prompts or results.

Each authenticated user can only create, read, update, and delete their own projects.

## `competitors`

This table stores competitors for a specific project.

- `project_id` ties each competitor row back to one project.
- `name` and `website_url` identify the competitor.
- `aliases` stores alternate names as a JSON array.

Competitor rows do not have their own `user_id`. Instead, access is granted only when the related project belongs to the current user.

## `analysis_runs`

This table stores each analysis job for a project.

- `user_id` ties the run to the signed-in owner.
- `project_id` ties the run to the project being analyzed.
- `status` tracks the run lifecycle, starting at `pending`.
- `mode` defaults to `web_assisted`.
- `rule_version` stores the prompt rules version used for this run.
- `kpi_schema_version` stores the evaluator output schema version used for the run. Existing rows are backfilled to `analysis_item_result_v1`.
- `project_snapshot` stores the project data and saved competitor set captured at run time.
- `rule_manifest_json` stores a structured rule manifest for auditability. Existing rows are backfilled with a minimal legacy manifest that marks the run as `core_v1` from the legacy rule-file system.
- `summary_json` stores aggregate output for the run, including summary metrics and top cited sources, and defaults to an empty JSON object.
- `error_message` can store failure details.
- `started_at`, `completed_at`, `created_at`, and `updated_at` record timing.

This table satisfies the MVP requirement to persist the exact project snapshot and prompt rules version used during each analysis run, and the V3 foundation adds explicit KPI schema and rule-manifest audit fields.

## `analysis_items`

This table stores prompt-level results inside a run.

- `run_id` ties each item to one analysis run.
- `prompt_key`, `prompt_bucket`, and `prompt_text` store the exact generated prompt metadata and text.
- `evaluator_version` stores the evaluator or normalizer version used for the item. Existing rows are backfilled to `analysis_normalizer_v1`.
- `prompt_set_key` stores the logical prompt set key. Existing rows are backfilled to `core`.
- `prompt_set_version` stores the explicit prompt set version. Existing rows are backfilled to `core_v1`.
- `prompt_origin` stores where the prompt came from. Existing rows are backfilled to `legacy_rule_file`.
- `counts_toward_visibility_score` makes score isolation explicit. Existing rows are backfilled to `true`, which preserves legacy core-only behavior.
- `prompt_library_id` can link an executed item back to an approved immutable prompt definition.
- `prompt_candidate_id` can link an executed item back to a reviewed prompt candidate for prompt-memory lineage.
- `status` starts at `pending` and can be updated as the item is processed.
- `raw_output` stores the raw model response text.
- `parsed_output` stores the structured parsed result as JSON.
- `target_mentioned` shows whether the tracked target appeared in the answer.
- `target_rank_position` stores the target's rank when it was mentioned.
- `source_urls` stores cited URLs as a JSON array.

During the Full V3 rollout, `analysis_runs` and `analysis_items` remain the product-facing compatibility storage that powers the existing app surfaces. New prompt-memory storage is additive and does not replace these tables yet.

The current analysis engine now dual-writes finalized item results into
`prompt_run_results` while keeping these compatibility tables intact. Legacy
rule-file executions still store `analysis_normalizer_v1` and
`analysis_item_result_v1` explicitly so rollout-era runs remain auditable.

Access to analysis items is protected through the owning analysis run, so users can only see items from their own runs.

## `prompt_library`

This internal table stores approved prompt definitions for prompt memory.

- Each row has immutable prompt text and a unique `prompt_hash`.
- Optional targeting fields such as `sector_key`, `target_type`, `geo_scope`, `geo_name`, `language_code`, `locale`, `persona_key`, `intent_stage`, and `prompt_bucket` support future prompt selection.
- `source_type` records where the prompt came from, such as legacy rule files, manual imports, or promoted prompt candidates.
- `lifecycle_status`, `is_core`, and `is_active` separate approval state from whether the prompt is actively selectable.
- `rule_version` and `core_prompt_set_version` preserve lineage to the rule pack or explicit core set version.
- `metadata` is a JSON object, `risk_flags` is a JSON array, and `supersedes_prompt_id` supports explicit prompt lineage over time.

## `prompt_generation_jobs`

This internal table stores async-friendly job records for exploratory prompt generation, optimizer suggestion generation, candidate validation, and similar future server-side work.

- `project_id`, `analysis_run_id`, and `source_prompt_set_id` optionally tie a job back to the project, run, or prompt set that triggered it.
- `job_type` is constrained so job families stay explicit and auditable.
- `status` tracks the job lifecycle from `pending` through terminal states such as `completed` or `failed`.
- Targeting fields such as `sector_key`, `target_type`, `geo_scope`, `geo_name`, and `language_code` preserve the context used to generate or validate candidates.
- `input_context` and `output_summary` are JSON objects for structured inputs and summarized outputs, while `validation_errors` is a JSON array.
- `raw_response` can store the unnormalized model payload for audit/debug use.
- `generator_version`, `model_provider`, and `model_name` preserve version lineage for generation logic and provider calls.

## `prompt_candidates`

This internal table stores generated or manually proposed prompts before they are approved into the prompt library.

- `generation_job_id` can link the candidate to the exploratory or optimizer job that created it.
- `candidate_text` stores the proposed prompt and `candidate_hash` is globally unique, mirroring `prompt_library.prompt_hash`, so identical prompt text does not create duplicate review queues.
- Targeting fields such as `sector_key`, `target_type`, `geo_scope`, `geo_name`, `language_code`, `persona_key`, `intent_stage`, and `prompt_bucket` preserve the candidate's intended selection context.
- `validation_status`, `review_status`, and `promotion_status` keep validation, human review, and library promotion separate.
- `rejection_reason`, `validation_errors`, `reviewed_by`, and `reviewed_at` support auditable rejection and approval workflows.
- `metadata` is a JSON object for structured candidate notes, supporting evidence, or future workflow details.
- `promoted_prompt_library_id` can link a promoted candidate to the immutable prompt-library row it created.

## `prompt_run_results`

This internal table stores one fact row per executed prompt instance for prompt memory, optimizer analysis, and auditable lineage.

- `project_id` and `analysis_run_id` keep each fact row attached to the project and run that produced it.
- `analysis_item_id` can link a fact row back to the compatibility `analysis_items` row during rollout without making that product-facing table do optimizer duty.
- `prompt_library_id`, `prompt_candidate_id`, `prompt_set_id`, and `prompt_set_item_id` preserve optional lineage back to the immutable prompt source, candidate, set, and set membership used at execution time.
- `prompt_set_key`, `prompt_set_version`, `prompt_role`, `prompt_bucket`, `prompt_origin`, `evaluator_version`, and `kpi_schema_version` make prompt selection, scoring scope, and evaluator lineage explicit at row level.
- `model_provider`, `model_name`, and `model_params` preserve the provider and model configuration used for that execution.
- `prompt_text`, `raw_answer`, `raw_citations`, and `evaluator_output` store the executed prompt, model output, citation payload, and structured evaluator result needed for audits and future optimizer logic.
- today’s legacy analysis flow writes `analysis_item_result_v1` style
  `evaluator_output` objects plus normalized compatibility facts derived from
  the stored `analysis_items` result, without requiring a second model call
- KPI-oriented fields such as `target_mentioned`, `target_rank_position`, `target_sentiment`, `recommendation_strength`, citation counts, competitor counts, and quality signals store optimizer-friendly facts directly instead of forcing rollup jobs to re-parse raw JSON later.
- `counts_toward_visibility_score` explicitly isolates whether a prompt row is eligible for the main score.
- Any AI Visibility Score query that reads `prompt_run_results` must filter `counts_toward_visibility_score = true` and either `prompt_set_key = 'core'` or `prompt_role = 'core'`. Diagnostic and exploratory rows may support the other five report sections, but they must never change the client-facing main score.
- the dual-write helper enforces that `diagnostic` and `exploratory` rows are
  never score-eligible, even if a caller passes
  `counts_toward_visibility_score = true`

## `prompt_performance_rollups`

This internal table stores aggregated prompt performance windows over time.

- `prompt_library_id` identifies the immutable approved prompt being measured, while `prompt_set_id` can optionally preserve the set context the prompt was evaluated within.
- `prompt_set_version` preserves explicit set-version context even when a legacy or compatibility row does not have a `prompt_set_id`.
- `window_start` and `window_end` define the aggregation window for the rollup row.
- `platform`, `evaluator_version`, and `kpi_schema_version` keep the rollup segmented by execution surface and evaluator contract when needed.
- `times_used`, mention/recommendation/top-rate fields, average rank and visibility fields, and quality signals such as `relevance_score`, `discrimination_score`, `stability_score`, `evidence_richness_score`, `actionability_score`, and `quality_score` give the optimizer a compact memory layer without scanning every raw fact row.
- `recommendation` is a JSON object for structured optimizer notes, promotion guidance, or retirement guidance for that prompt and window.
- The uniqueness rule is scoped to prompt, prompt-set context, prompt-set version, time window, platform, evaluator version, and KPI schema version so the same rollup window is not silently duplicated.

## `prompt_sets`

This internal table stores versioned prompt-set containers such as `core_v1`, `diagnostic_v1`, and `exploratory_v1`.

- `set_key` is the stable family key, such as `core`.
- `set_version` is the explicit immutable version, such as `core_v1`.
- The foundation migration uses `unique(set_key, set_version)` rather than `unique(set_key)` so future versions like `core_v2` can coexist without rewriting history.
- `set_type` is constrained to `core`, `diagnostic`, or `exploratory`.
- `selection_policy` is a JSON object for future rule-driven or optimizer-driven selection settings.
- The migration seeds one compatibility row for legacy `core_v1`.

## `prompt_set_items`

This internal table stores prompt membership inside a prompt set.

- `prompt_set_id` ties the row to one set container.
- `prompt_library_id` ties the row to one approved prompt definition.
- `role`, `prompt_bucket`, `weight`, and `sort_order` control how the set is assembled and ordered.
- `counts_toward_visibility_score` is stored at membership level so only core-scoring items can contribute to the AI Visibility Score.

## `kpi_evaluator_versions`

This internal table is the registry for evaluator logic and KPI schema compatibility.

- `evaluator_version` is the unique version identifier.
- `evaluator_name` is the human-readable label for the evaluator implementation.
- `kpi_schema_version` stores the output schema version the evaluator emits.
- `output_schema` stores a JSON object describing that schema contract.
- `status`, `activated_at`, and `deprecated_at` support explicit lifecycle management.
- The migration seeds `analysis_normalizer_v1` with `analysis_item_result_v1` to match backfilled legacy runs and items.

## `project_metrics` view

This view is meant to power dashboard summaries. It returns one row per project with:

- `project_id`
- `latest_run_at`
- `mention_rate`
- `average_rank`
- `citation_rate`
- `competitor_share`
- `visibility_score`

How it works:

- It looks for the latest **completed** analysis run for each project.
- It calculates metrics from that run's `analysis_items`.
- `mention_rate` is the share of prompts where `target_mentioned = true`.
- `average_rank` is the average `target_rank_position` for prompts where the target was mentioned.
- `citation_rate` is the share of prompts where `source_urls` contains at least one URL.
- `competitor_share` is the average competitor count per prompt. The SQL reads that count from `parsed_output` if the parsed JSON includes a competitor array or a numeric `competitor_count`; otherwise it falls back to `0`.
- `visibility_score` follows the MVP formula:

`round(100 * (0.5 * mention_rate + 0.3 * average_rank_score + 0.2 * citation_rate))`

Projects without a completed run still appear in the view. In that case, `latest_run_at` is `null`, rates default to `0`, and `average_rank` stays `null` because there is no ranking data yet.

The current view still reads from `analysis_items` during rollout. If client-facing scoring later reads from `prompt_run_results`, it must preserve the same core-only rule by filtering to rows where `counts_toward_visibility_score = true` and either `prompt_set_key = 'core'` or `prompt_role = 'core'`.
