# V3 Client-Ready Prompt Engine Plan (Full V3)

## 1. Summary

- This is **Full V3**, not Lean V3.
- Full V3 includes both:
  - client-ready reporting
  - a real prompt-memory and prompt-optimizer system
- Keep the current stack where possible:
  - Next.js App Router
  - React
  - TypeScript
  - direct Supabase SQL
  - OpenAI Responses API
  - Structured Outputs
  - request-driven analysis runs
- The client-facing product must stay simple and expose exactly these six sections:
  1. AI Visibility Score
  2. Search Intent Breakdown
  3. Competitor Comparison
  4. Recommendation Quality
  5. Citation & Evidence Strength
  6. Growth Opportunities
- Critical product rule:
  - **AI Visibility Score is computed from core prompts only**
  - diagnostic and exploratory prompts may support the other report sections and Growth Opportunities
  - diagnostic and exploratory prompts must never silently change the main score
- The current 10-prompt pack becomes the compatibility-preserving legacy `core_v1`.
- Any future improvement to the main scoring set must use a new explicit version such as `core_v2`, not a silent edit to `core_v1`.
- This document is the canonical implementation plan only.
- This step is docs-only. It does **not** create migrations or production code yet.

## 2. Current Architecture Summary

Today the app is a Next.js App Router application with shared business logic in `lib/*`, route handlers in `app/api/*`, and direct Supabase access instead of an ORM. Authentication is magic-link based. Onboarding happens at `/projects/new`, where the app can preview competitor suggestions before the project is saved.

Prompt generation is currently server-side only and driven by JSON rule files in `config/prompt-rules`. The live prompt engine uses `base.json`, one sector pack, and the Singapore geo pack. The current hidden pack is a single 10-prompt pack across 8 buckets, which the onboarding review step collapses into 7 user-facing review groups.

Analysis runs are synchronous request-driven flows. The server generates hidden prompts, stores a project snapshot, evaluates prompts through the OpenAI Responses API using Structured Outputs, optionally runs the site audit, and stores the results for the dashboard, project workspace, and run history.

There is currently no shipped prompt-memory system, no prompt candidate workflow, no prompt optimizer, and no admin prompt-management UI.

## 3. Existing Files And Modules Involved

### Prompt generation and rules

- `config/prompt-rules/base.json`
- `config/prompt-rules/geo/singapore.json`
- `config/prompt-rules/sectors/*.json`
- `config/prompt-rules/website.json`
- `config/prompt-rules/service.json`
- `config/prompt-rules/product.json`
- `config/prompt-rules/brand.json`
- `lib/prompt-engine.ts`
- `docs/prompt-rules.md`

Important note:
- The legacy `website.json`, `service.json`, `product.json`, and `brand.json` files are leftovers and are not the active input to `lib/prompt-engine.ts`.

### Analysis and provider integration

- `lib/analysis-engine.ts`
- `lib/analysis-normalizer.ts`
- `lib/openai-client.ts`
- `lib/source-normalization.ts`
- `lib/site-audit.ts`
- `lib/competitor-suggester.ts`
- `docs/analysis-engine.md`
- `docs/competitor-suggestions.md`

### Reporting and UX

- `lib/sme-geo-metrics.ts`
- `lib/dashboard.ts`
- `lib/reporting-taxonomy.ts`
- `app/(app)/dashboard/page.tsx`
- `app/(app)/projects/[id]/page.tsx`
- `app/(app)/runs/page.tsx`
- `app/(app)/runs/[id]/page.tsx`
- `components/dashboard/dashboard-v2-view.tsx`
- `components/projects/project-workspace-client.tsx`
- `docs/dashboard.md`

### Schema and product docs

- `database/001_init.sql`
- `docs/schema.md`
- `docs/mvp-plan.md`
- `AGENTS.md`

## 4. Current Data Model Summary

The product direction and AGENTS notes describe the live baseline tables as:

- `profiles`
- `projects`
- `competitors`
- `analysis_runs`
- `analysis_items`
- `analysis_sources`
- `site_audits`
- `action_items`

Important current storage patterns:

- prompt text is stored per analysis item
- `analysis_runs` stores a project snapshot and summary JSON
- `analysis_items` stores parsed evaluator output as structured JSON
- `analysis_sources` stores normalized source evidence
- site audit findings and action items are stored separately

Important repo note for implementers:

- The local repository currently shows `database/001_init.sql`
- AGENTS notes refer to a broader live baseline through `database/006_db_contract_hardening.sql`
- Before Full V3 migrations are added, the team should reconcile that migration history so the repo and the live contract match

## 5. Existing Analysis Flow Summary

1. A signed-in user lands on `/projects/new`.
2. The app collects target, sector, location, website, and description details.
3. The onboarding flow can suggest competitors before the project is saved.
4. The user saves the project and competitors.
5. The server generates hidden prompts from the rule files.
6. The app creates an analysis run and saves the project snapshot.
7. The server evaluates prompts synchronously through OpenAI with Structured Outputs.
8. The app normalizes the output, stores structured JSON, and stores normalized sources.
9. If a website URL exists, the site audit can run in the same request-driven flow.
10. The dashboard, project workspace, and run history read the stored results back out.

## 6. Proposed V3 Architecture

Full V3 keeps the current stack and request-driven model, but adds explicit internal layers and memory over time.

### Required internal systems

- Core Prompt Set
- Diagnostic Prompt Set
- Exploratory Prompt Set
- Prompt Library
- Prompt Candidates
- Prompt Performance Rollups
- Prompt Optimizer
- KPI Evaluation Engine
- Scoring Engine

### Proposed behavior

- Keep JSON rule files as the stable starting point for the legacy prompt engine.
- Treat the current 10-prompt pack as compatibility-preserving legacy `core_v1`.
- Store approved reusable prompts in the Prompt Library.
- Store generated or proposed prompts as Prompt Candidates until they are reviewed.
- Store executed prompt facts in prompt run results.
- Store aggregated performance history in prompt performance rollups.
- Let the Prompt Optimizer read those rollups and recommend:
  - new exploratory prompts
  - promotion from exploratory to diagnostic
  - retirement of weak exploratory prompts
  - future candidate ideas for a later explicit `core_v2`

### Core scoring rule

- `AI Visibility Score` uses **core prompts only**
- diagnostic and exploratory prompts can support:
  - Search Intent Breakdown
  - Competitor Comparison
  - Recommendation Quality
  - Citation & Evidence Strength
  - Growth Opportunities
- diagnostic and exploratory prompts must never silently affect the main score

### Versioning rule

- The current scoring set is `core_v1`
- future main-score improvements must ship as a new explicit version such as `core_v2`
- historical runs must keep the exact prompt-set version they used

## 7. Proposed Database / Model Changes

### Required new tables

- `prompt_library`
- `prompt_sets`
- `prompt_set_items`
- `prompt_generation_jobs`
- `prompt_candidates`
- `prompt_run_results`
- `prompt_performance_rollups`
- `kpi_evaluator_versions`

### Required compatibility additions

Add these fields to existing tables:

- `analysis_items.evaluator_version`
- `analysis_items.prompt_set_key`
- `analysis_items.prompt_set_version`
- `analysis_items.prompt_origin`
- `analysis_items.counts_toward_visibility_score`
- `analysis_items.prompt_library_id` nullable if suitable
- `analysis_items.prompt_candidate_id` nullable if suitable
- `analysis_runs.kpi_schema_version`
- `analysis_runs.rule_manifest_json`

### What each new table is for

- `prompt_library`
  - approved reusable prompts
  - immutable lineage for promoted prompts
- `prompt_sets`
  - versioned containers such as `core_v1`, `diagnostic_v1`, `exploratory_v1`
  - should support multiple explicit versions for the same family key, so `core_v1` and `core_v2` can coexist
- `prompt_set_items`
  - membership and ordering inside each prompt set
- `prompt_generation_jobs`
  - records for exploratory generation and future optimizer jobs
- `prompt_candidates`
  - generated or manually proposed prompts awaiting validation and review
- `prompt_run_results`
  - one fact row per executed prompt instance for optimizer and memory use
- `prompt_performance_rollups`
  - aggregated prompt performance across runs over time
- `kpi_evaluator_versions`
  - registry of evaluator logic versions and KPI schema compatibility
  - foundation should seed the legacy evaluator contract as `analysis_normalizer_v1` with `analysis_item_result_v1`

### Compatibility rule

- Keep `analysis_runs` and `analysis_items` as the main product-facing storage during rollout
- add `prompt_run_results` as the optimizer-friendly fact table
- dual-write lineage and KPI facts so current UI surfaces do not break while V3 is being introduced
- any AI Visibility Score query that reads `prompt_run_results` must filter `counts_toward_visibility_score = true` and either `prompt_set_key = 'core'` or `prompt_role = 'core'`
- `database/010_project_metrics_v3.sql` should leave `project_metrics` untouched during cutover, add a stable `project_metrics_v2` compatibility snapshot, and define `project_metrics_v3` with an explicit core-only score guardrail
- `project_metrics_v3` may fall back to `analysis_items` for legacy runs that do not have `prompt_run_results` yet, but it must never mix non-core rows into the main score

### Migration sequence

When implementation begins, add migrations in this order:

- `database/007_prompt_library_foundation.sql`
- `database/008_prompt_candidates_and_jobs.sql`
- `database/009_prompt_run_results_and_rollups.sql`
- `database/010_project_metrics_v3.sql`

## 8. Proposed Service / Module Changes

### Required modules

- `lib/prompt-rule-loader.ts`
  - load and validate prompt rule files
  - import legacy `core_v1` prompt definitions into the prompt library
- `lib/prompt-library.ts`
  - prompt library access and persistence helpers
- `lib/exploratory-prompt-generator.ts`
  - create new exploratory prompt candidates server-side
- `lib/prompt-candidate-validator.ts`
  - dedupe, validation, and basic quality checks
- `lib/prompt-candidate-review.ts`
  - approval, rejection, archive, and promotion logic
- `lib/prompt-set-manager.ts`
  - prompt-set creation, versioning, and membership helpers
- `lib/kpi-evaluation-engine.ts`
  - structured evaluator schema
  - evaluator versioning
  - KPI schema versioning
- `lib/scoring-engine.ts`
  - deterministic scoring
  - main-score isolation to core prompts only
- `lib/prompt-run-results.ts`
  - dual-write prompt lineage and KPI facts
- `lib/prompt-rollups.ts`
  - aggregate prompt performance over time
- `lib/prompt-optimizer.ts`
  - generate optimizer recommendations from rollups

### Integration notes

- keep prompt generation server-side only
- keep OpenAI calls server-side only
- keep Structured Outputs for evaluator parsing
- keep request-driven runs unless later profiling proves background execution is required

## 9. Report / Dashboard Changes

The client-facing product must expose exactly these six sections only:

1. AI Visibility Score
2. Search Intent Breakdown
3. Competitor Comparison
4. Recommendation Quality
5. Citation & Evidence Strength
6. Growth Opportunities

### Client-facing simplicity rule

Do **not** introduce client-facing labels such as:

- Benchmark AI Visibility Score
- Expanded Visibility Score
- Experimental Discovery Insights

### UI rules

- keep hidden prompts out of the normal UI
- keep internal terms out of the normal UI:
  - Core Prompt Set
  - Diagnostic Prompt Set
  - Exploratory Prompt Set
  - Prompt Library
  - Prompt Candidates
  - Prompt Optimizer
  - KPI Evaluation Engine
  - Scoring Engine
- align `/dashboard`, `/projects/[id]`, and `/runs/[id]` to the six report sections

## 10. Admin Changes

Add internal-only admin surfaces behind an allowlist such as `ADMIN_EMAILS`.

### Required admin surfaces

- `/admin/prompt-library`
- `/admin/prompt-sets`
- `/admin/prompt-candidates`
- `/admin/prompt-performance`
- `/admin/prompt-optimizer`
- `/admin/runs/[id]`

### What admin should support

- prompt library inspection
- prompt-set inspection and version history
- candidate review
- candidate approval, rejection, and promotion
- prompt performance review
- optimizer recommendation review
- run-level debug inspection

### Run debug view should show

- hidden prompt text
- prompt lineage
- prompt-set key
- prompt-set version
- evaluator version
- KPI schema version
- normalized KPI JSON
- score breakdown JSON

## 11. Testing Plan

Add or update tests for:

- prompt rule loading
- prompt library persistence
- candidate validation
- candidate approval, rejection, archive, and promotion
- prompt run result persistence
- prompt performance rollups
- optimizer recommendations
- evaluator version persistence
- KPI schema version persistence
- AI Visibility Score exclusion of non-core prompts
- client-facing terminology
- six-section report contract

Testing rules:

- use mocks and fixtures for OpenAI
- do not call real external AI APIs in unit tests
- fail loudly on parsing, scoring, and evaluation errors

## 12. Rollout Plan

### 1. Foundations

- create the canonical plan doc
- reconcile the baseline migration history
- add the V3 schema
- define evaluator and KPI schema versioning
- import the current 10-prompt pack as compatibility-preserving legacy `core_v1`

### 2. Dual-write and lineage

- keep current product storage working
- add prompt lineage and evaluator metadata
- dual-write into `prompt_run_results`

### 3. Non-core prompt intelligence

- introduce diagnostic and exploratory prompt sets
- generate prompt candidates
- validate and review candidates
- keep the main score core-only

### 4. Rollups and optimizer

- aggregate prompt performance over time
- surface optimizer recommendations
- require explicit review before promotion

### 5. Client-ready report cutover

- update dashboard, workspace, and run detail to the six-section client report
- switch to `AI Visibility Score` terminology
- use the core-only score path in client reporting

### 6. Future core evolution

- introduce later improvements only as explicit versions such as `core_v2`
- compare `core_v1` and `core_v2` before any default switch
- do not rewrite historical runs

## 13. Risks And Assumptions

### Risks

- Optimizer contamination risk:
  - optimizer or rollup logic could accidentally leak non-core prompts into the main score
- Prompt-library complexity risk:
  - approval, lineage, and set versioning can become messy if the data model is not disciplined
- Latency risk:
  - exploratory volume can grow too quickly inside a synchronous request-driven run
- Governance risk:
  - future core-set upgrades need explicit process or score comparability will erode
- Baseline migration risk:
  - the repo currently does not visibly contain the full `001` through `006` migration history described in AGENTS

### Assumptions

- the current 10-prompt pack becomes compatibility-preserving legacy `core_v1`
- Full V3 is in scope
- prompt memory and optimizer infrastructure are in scope now, not deferred
- request-driven runs remain the default unless profiling later proves otherwise

## 14. Step-By-Step Implementation Checklist

1. Keep this document as the canonical V3 plan.
2. Reconcile the local migration history with the live baseline described in AGENTS.
3. Add `database/007_prompt_library_foundation.sql`.
4. Add `database/008_prompt_candidates_and_jobs.sql`.
5. Add `database/009_prompt_run_results_and_rollups.sql`.
6. Add `database/010_project_metrics_v3.sql`.
7. Import the current 10-prompt pack into the prompt library as legacy `core_v1`.
8. Add the required V3 modules under `lib/`.
9. Refactor the analysis flow to persist prompt-set metadata, evaluator version, KPI schema version, and prompt lineage.
10. Add dual-write support into `prompt_run_results`.
11. Add prompt performance rollups.
12. Add prompt optimizer recommendations.
13. Add the internal admin surfaces.
14. Update client-facing report terminology and layout to the six approved sections only.
15. Add and update tests.
16. Confirm that diagnostic and exploratory prompts do not change AI Visibility Score.
17. Only introduce future main-score changes through a new explicit version such as `core_v2`.

## 15. Exact Commands A Beginner Should Run To Test The Work

Use these commands **after** the Full V3 implementation lands.

### Local setup

```powershell
npm install
Copy-Item .env.example .env.local
```

Then fill in the required environment variables in `.env.local`.

### Prompt sanity check

```powershell
npm run inspect:prompts -- dentists
```

### Automated checks

```powershell
npm test
npm run lint
npm run build
```

### Run the app

```powershell
npm run dev
```

### Manual checks

1. Open `/auth/sign-up` or `/auth/login`
2. Create a project at `/projects/new`
3. Save competitors
4. Start the first analysis
5. Confirm the client-facing product shows exactly these six sections:
   - AI Visibility Score
   - Search Intent Breakdown
   - Competitor Comparison
   - Recommendation Quality
   - Citation & Evidence Strength
   - Growth Opportunities
6. Confirm the client-facing UI does **not** show:
   - Benchmark AI Visibility Score
   - Expanded Visibility Score
   - Experimental Discovery Insights
7. Confirm admin pages expose prompt library, prompt sets, candidates, rollups, optimizer recommendations, evaluator version, and KPI schema version
8. Confirm diagnostic and exploratory prompts can support insight sections
9. Confirm diagnostic and exploratory prompts do **not** change AI Visibility Score
10. Query `project_metrics_v3` and confirm `metrics_source` shows whether the latest run came from `prompt_run_results` or legacy `analysis_items`

### Migration reminder

When the implementation work begins, apply the planned V3 migrations in this order:

- `database/007_prompt_library_foundation.sql`
- `database/008_prompt_candidates_and_jobs.sql`
- `database/009_prompt_run_results_and_rollups.sql`
- `database/010_project_metrics_v3.sql`
