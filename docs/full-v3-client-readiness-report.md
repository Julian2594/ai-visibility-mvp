# Full V3 Client Readiness Report

Date: 2026-04-24

## Outcome

Full V3 is close to client-ready. The core score path, client-facing naming,
prompt dual-write, prompt lineage, evaluator/schema persistence, and admin
route gating review as acceptable for release with the critical governance
guardrails below now enforced in code.

## Critical fixes applied

- Blocked prompt-library archive/reactivate actions for prompts that still
  belong to an active core prompt set. This prevents silently changing the live
  core score path through prompt lifecycle toggles.

- Blocked in-place membership edits to active core prompt sets after that
  version has already been used in analysis runs. Future changes must go
  through a new explicit version such as `core_v2`.

- Blocked non-core prompt-library rows and mismatched `core_prompt_set_version`
  rows from being added to core prompt sets.

- Added regression coverage for the new core-governance guardrails.

## Review summary

- AI Visibility Score isolation: passes. The score remains limited to core
  prompts with `counts_toward_visibility_score = true` in the scoring engine,
  analysis summary, prompt-run lineage normalization, and SQL metrics view.

- Diagnostic/exploratory leakage into main score: not found in the reviewed V3
  paths.

- Client-facing banned labels/internal terms: the normal client report files
  remain clean; internal terminology stays in admin/docs only.

- Prompt text mutability after use: guarded in the prompt-library service and
  covered by tests.

- Evaluator/schema/lineage persistence: present across `analysis_runs`,
  `analysis_items`, `prompt_run_results`, and run manifests, with the remaining
  non-critical gaps called out in
  [full-v3-known-limitations.md](/C:/Projects/ai-visibility-mvp/docs/full-v3-known-limitations.md).

- Optimizer auto-promotion into core: not found. Current optimizer output stays
  advisory and explicitly requires a new versioned core workflow.

- Admin access: reviewed admin pages and admin APIs remain gated to admins.

## Migration notes

- Existing environments still need the manual SQL migration sequence applied in
  order. In practice, Full V3 admin behavior depends on at least
  `011_prompt_library_active_status.sql` and
  `012_prompt_rollup_prompt_set_version.sql` being present.

- The SQL metrics views still deserve a follow-up migration for
  `completed_with_errors` latest-run handling. That risk is documented as
  non-critical for this pass because the app already renders project/run detail
  reports from the saved run summary directly.

## Verification

- Focused governance regression tests: passed.
- Full `npm test`: passed.
- `npm run lint`: passed.
- `npm run build`: passed.
