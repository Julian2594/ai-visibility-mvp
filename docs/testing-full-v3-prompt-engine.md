# Full V3 Testing

This repository already includes a Full V3 QA and regression suite built on the Node test runner with fixtures and in-memory Supabase mocks. The suite covers prompt memory, candidates, exploratory generation, prompt sets, KPI evaluation, scoring, dual-write storage, rollups, optimizer recommendations, client reporting, and admin surfaces without calling external AI APIs.

## What the suite covers

- `tests/prompt-rule-loader.test.ts`: legacy `core_v1` import, deterministic membership, and score eligibility rules.
- `tests/prompt-library-and-set-manager.test.ts`: prompt library persistence, immutability, archive/reactivate lifecycle, and prompt-set loading for core, diagnostic, and exploratory flows.
- `tests/prompt-candidate-workflow.test.ts`: candidate validation, approval, rejection, promotion, duplicate blocking, and default non-core promotion behavior.
- `tests/exploratory-prompt-generator.test.ts`: structured-output acceptance, malformed JSON rejection, leakage rejection, generation-job recording, and no automatic core insertion.
- `tests/kpi-evaluation-engine.test.ts`: evaluator/schema version persistence, mention/rank/citation handling, competitor detection, and explicit evaluator failures.
- `tests/scoring-engine.test.ts`: scoring formulas, AI Visibility Score scope, report section metrics, and growth-opportunity generation.
- `tests/prompt-run-results.test.ts`: dual-write storage from analysis items, prompt lineage, evaluator/schema version storage, and visible errors.
- `tests/prompt-rollups.test.ts`: rollup math, quality-score formula, version-aware aggregation, safe quality sync, and idempotent refresh.
- `tests/prompt-optimizer.test.ts`: optimizer actions, exploratory coverage recommendations, and no automatic core promotion.
- `tests/client-report.test.ts`: exactly six approved client sections, banned label checks, internal-term suppression, and methodology note coverage.
- `tests/analysis-engine.test.ts`: end-to-end V3 orchestration, supporting prompt execution flags, dual-write rows, and explicit provider/evaluator failures.
- `tests/admin.test.ts`: admin allowlist helpers, protected admin layout, and route/page regression checks for prompt library, candidates, performance, optimizer, and run debug.

## How to run it

Run the Full V3 regression suite:

```bash
npm test
```

Run repository validation required by the definition of done:

```bash
npm run lint
npm run build
```

## Test design

- Fixtures live under `tests/fixtures/prompt-v3/`.
- Path alias support and `server-only` shims are provided by `tests/node-test-register.mjs` and `tests/node-test-loader.mjs`.
- The suite uses mocks for Supabase clients and structured-output responses, so it does not call OpenAI or other external AI APIs.
- Most V3 tests are deterministic unit and integration-style checks over library modules, with route/page regression tests for admin and client-safe UI constraints.

## Residual gaps

- There is still no browser-driven E2E suite for clicking through admin actions or customer report pages.
- There is no live Supabase integration test against a real database schema snapshot.

The current suite is strong for QA and regression protection in CI, but those two areas are still the main remaining risk outside unit and mocked integration coverage.
