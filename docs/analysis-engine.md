# Analysis Engine

This app now has a server-side analysis engine in `lib/analysis-engine.ts`.
It is designed to analyze generated prompts without exposing those prompts in
the normal UI.

## Where model and mode config lives

OpenAI model selection is centralized in `lib/openai-client.ts`.

- the shared MVP default model is `gpt-5.4-mini`
- competitor suggestions read their model from the same file
- analysis mode config also lives there, with one MVP mode: `web_assisted`

Optional server-side overrides:

- `OPENAI_DEFAULT_MODEL`
- `OPENAI_COMPETITOR_MODEL`
- `OPENAI_ANALYSIS_MODEL`

Internal Full V3 supporting-prompt flags are also server-side only and stay off
by default:

- `ANALYSIS_ENABLE_DIAGNOSTIC_PROMPTS=false`
- `ANALYSIS_ENABLE_EXPLORATORY_PROMPTS=false`
- `ANALYSIS_DIAGNOSTIC_PROMPT_SET_VERSION=diagnostic_v1`
- `ANALYSIS_EXPLORATORY_PROMPT_SET_VERSION=exploratory_v1`
- `ANALYSIS_DIAGNOSTIC_PROMPT_LIMIT=3`
- `ANALYSIS_EXPLORATORY_PROMPT_LIMIT=2`
- `ANALYSIS_SUPPORTING_PROMPT_SYNC_WARNING_COUNT=5`

These values are never read from client-side code.

The prompt-limit defaults are intentionally conservative because the current run
path still executes prompts sequentially inside the request-driven analysis
flow. When supporting prompts are enabled, the run manifest and `summary_json`
now record supporting prompt counts plus a visible synchronous latency-risk
level.

## Analysis flow

1. Server code loads the signed-in project and its saved competitors from
   Supabase.
2. The caller either passes generated prompts in or lets the engine call
   `generatePromptsForProject(project)` internally.
   - when prompts are generated internally, the engine also loads the active
     `core_v1` prompt set from the prompt library/set manager and overlays that
     lineage onto the rendered 10-prompt compatibility pack
   - when the internal diagnostic or exploratory flags are enabled, the engine
     also appends prompts from the active `diagnostic_v1` or `exploratory_v1`
     set versions, capped by the configured prompt limits
3. The engine creates one `analysis_runs` row with:
   - `user_id`
   - `project_id`
   - `mode`
   - `rule_version`
   - `kpi_schema_version = kpi_facts_v1`
   - `rule_manifest_json`, including the active prompt-set lineage and scoring
     manifest metadata
   - `rule_manifest_json.supporting_prompt_execution`, including enabled flags,
     selected prompt counts, configured limits, and a visible sequential
     latency-risk level
   - the exact `project_snapshot`, including both the saved project fields and
     the saved competitors captured for that run
4. The engine inserts one `analysis_items` row per generated prompt with:
   - `prompt_key`
   - `prompt_bucket`
   - `prompt_text`
   - prompt lineage fields such as `prompt_set_key`, `prompt_set_version`,
     `prompt_origin`, `counts_toward_visibility_score`, and prompt library or
     candidate ids when the prompt metadata includes them
   - V3 evaluator metadata:
     `evaluator_version = kpi-evaluator-v1`
   - initial `pending` status
5. Each item is processed server-side, one prompt at a time:
   - status becomes `running`
   - the OpenAI Responses API is called
   - web search is enabled
   - Structured Outputs enforce the analysis schema
6. On provider success, the engine also runs the KPI Evaluation Engine.
   - normalized V3 facts are stored inside `analysis_items.parsed_output`
   - `analysis_items.target_mentioned`, `target_rank_position`, and
     `source_urls` are updated from the normalized evaluator facts
   - provider, evaluator, and scoring failures stay explicit instead of
     silently falling back
7. On full item success, the engine stores:
   - `raw_output` as the raw JSON text returned by the model
   - `parsed_output` as the legacy normalized payload plus nested KPI
     evaluation details and normalized V3 facts
   - `target_mentioned`
   - `target_rank_position`
   - `source_urls`
   - final item status `completed`
8. On item failure, the engine does not stop the whole run immediately:
   - that `analysis_items` row is marked `failed`
   - `raw_output` stores the error text or raw invalid output
   - `parsed_output` stores an explicit provider, evaluator, or scoring error
     object for debugging
   - the engine continues with the remaining prompts
9. After each item reaches a final state, the engine also dual-writes one
   `prompt_run_results` row for the same executed prompt:
   - `analysis_runs` and `analysis_items` remain the product-facing
     compatibility storage during rollout
   - `prompt_run_results` becomes the optimizer-oriented fact table
   - when KPI evaluation succeeds, prompt-run rows store the normalized V3
     facts and per-prompt scoring-engine output
   - `diagnostic` and `exploratory` prompts are forced to
     `counts_toward_visibility_score = false` even if a caller tries to mark
     them otherwise
10. After all prompts finish, the engine updates `analysis_runs` with:
   - final status
   - `summary_json`
   - legacy compatibility summary fields that keep the current dashboard and
     run pages working
   - `summary_json.supporting_prompt_execution`, which mirrors the selected
     supporting prompt counts, configured limits, and sequential latency-risk
     metadata for the run
   - nested `summary_json.v3_score_breakdown`, populated by the V3 Scoring
     Engine
   - nested `summary_json.v3_score_breakdown.supporting_prompt_execution`,
     which makes section-level supporting-prompt coverage explicit for the
     supporting report sections
   - top cited source counts inside `summary_json.top_cited_sources`
   - `completed_at`
   - a run-level error message when some or all items failed

## Score guardrail

- the client-facing `AI Visibility Score` remains the legacy compatibility
  score during this phase
- that score is still derived from core prompts only
- diagnostic and exploratory prompts can be stored and scored internally, but
  they do not change the main score
- diagnostic prompts can enrich supporting internal sections such as
  competitor comparison, while exploratory prompts can enrich Growth
  Opportunities, without affecting the main score

## Supported mode

The MVP supports one analysis mode:

- `web_assisted`

That mode uses the OpenAI Responses API with web search and the centralized
default model config.

## Output schema

Successful analysis items normalize to this shape:

```json
{
  "answer_text": "string",
  "target_mentioned": true,
  "target_rank_position": 1,
  "mentioned_entities": [
    {
      "name": "string",
      "entity_type": "target | competitor | other",
      "matched": true,
      "rank_position": 1,
      "snippet": "string or null"
    }
  ],
  "competitor_mentions": [
    {
      "name": "string",
      "mentioned": true,
      "rank_position": 2
    }
  ],
  "source_urls": ["string"],
  "confidence_notes": "string"
}
```

Implementation note:

- `target_rank_position` is normalized to `0` inside `parsed_output` when the
  target is not mentioned or no clear rank is available
- the dedicated `analysis_items.target_rank_position` column is stored as
  `null` unless the target was actually ranked
- `competitor_mentions` contains only saved competitors that were actually
  mentioned, which keeps `competitor_share` aligned with the SQL metrics view

## Single-prompt MVP path

The engine already supports analyzing one generated prompt for one project by
passing a prompt subset:

```ts
const prompts = generatePromptsForProject(project).slice(0, 1);

await runAnalysisForProject({
  supabase,
  userId: user.id,
  project,
  competitors,
  prompts,
});
```

This creates one run row, one analysis item row, calls OpenAI server-side, and
stores both the raw output and parsed output in `analysis_items`.
