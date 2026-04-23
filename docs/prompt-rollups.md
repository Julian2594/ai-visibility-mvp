# Prompt Rollups

`lib/prompt-rollups.ts` computes deterministic prompt-memory rollups from
`prompt_run_results` and upserts them into `prompt_performance_rollups`.

Those rollups are the input layer for the admin-only prompt optimizer described
in `docs/prompt-optimizer.md`.

## What the module does

- groups prompt runs by:
  - `prompt_library_id`
  - `prompt_set_id`
  - `prompt_set_version`
  - `evaluator_version`
  - `kpi_schema_version`
  - date window
  - optional `platform`
- computes:
  - `times_used`
  - mention, recommendation, top-3, top-recommendation, and passing-mention rates
  - average target rank, average visibility score, and average competitor mentions
  - `relevance_score`
  - `discrimination_score`
  - `stability_score`
  - `evidence_richness_score`
  - `actionability_score`
  - `quality_score`
- uses idempotent upserts so the same refresh can be re-run safely
- keeps errors visible by throwing when inputs are invalid or when a requested
  prompt-library quality sync is not safe

## Refresh rollups

Use the store from a request path, an admin action, or a one-off script:

```ts
import { createPromptRollupsStore } from "@/lib/prompt-rollups";

const promptRollups = createPromptRollupsStore(supabase);

await promptRollups.refreshRollups({
  window_start: "2026-04-01",
  window_end: "2026-04-30",
  evaluator_version: "kpi-evaluator-v1",
  kpi_schema_version: "kpi_facts_v1",
});
```

## Safe prompt-library sync

`refreshRollups()` can also update prompt-level quality fields in
`prompt_library`, but only when the caller requests it explicitly and the scope
is safe.

The sync is allowed only when:

- `update_prompt_library_quality` is `true`
- `evaluator_version` is pinned
- `kpi_schema_version` is pinned
- the refresh is not narrowed to one prompt set
- `platform` is `null`
- the requested window covers the full canonical history for each prompt inside
  that evaluator/schema slice

Example:

```ts
await promptRollups.refreshRollups({
  window_start: "2026-01-01",
  window_end: "2026-12-31",
  prompt_library_ids: ["prompt-library-1", "prompt-library-2"],
  evaluator_version: "kpi-evaluator-v1",
  kpi_schema_version: "kpi_facts_v1",
  update_prompt_library_quality: true,
});
```

If that scope is not safe, the module throws instead of silently overwriting
`prompt_library` quality fields.
