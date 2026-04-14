# Database Schema

This document explains the MVP database layer in plain English. The SQL lives in `database/001_init.sql` and is meant to be run manually in Supabase. It is not applied automatically by the app.

## Shared behavior

- `pgcrypto` is enabled so the app can use `gen_random_uuid()` for primary keys.
- Every table has `created_at` and/or `updated_at` timestamps.
- A shared trigger function updates `updated_at` automatically whenever a row changes.
- Row Level Security (RLS) is enabled on every user-owned table.
- `projects` and `analysis_runs` are protected directly by `user_id`.
- `competitors` are protected through the owning project.
- `analysis_items` are protected through the owning analysis run.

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
- `project_snapshot` stores the project data and saved competitor set captured at run time.
- `summary_json` stores aggregate output for the run, including summary metrics and top cited sources, and defaults to an empty JSON object.
- `error_message` can store failure details.
- `started_at`, `completed_at`, `created_at`, and `updated_at` record timing.

This table satisfies the MVP requirement to persist the exact project snapshot and prompt rules version used during each analysis run.

## `analysis_items`

This table stores prompt-level results inside a run.

- `run_id` ties each item to one analysis run.
- `prompt_key`, `prompt_bucket`, and `prompt_text` store the exact generated prompt metadata and text.
- `status` starts at `pending` and can be updated as the item is processed.
- `raw_output` stores the raw model response text.
- `parsed_output` stores the structured parsed result as JSON.
- `target_mentioned` shows whether the tracked target appeared in the answer.
- `target_rank_position` stores the target's rank when it was mentioned.
- `source_urls` stores cited URLs as a JSON array.

Access to analysis items is protected through the owning analysis run, so users can only see items from their own runs.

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
