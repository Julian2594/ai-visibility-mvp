# Prompt Optimizer

`lib/prompt-optimizer.ts` reads prompt performance rollups and produces
deterministic, admin-facing recommendations for prompt lifecycle decisions.

## Recommendation actions

- `needs_more_data`
- `promote_to_diagnostic`
- `consider_for_next_core_version`
- `archive`
- `keep_active`
- `generate_more_exploratory_candidates`

## Lifecycle thresholds

- `needs_more_data` when `times_used < 10`
- `promote_to_diagnostic` when:
  - `times_used >= 10`
  - `quality_score >= 0.72`
  - `stability_score >= 0.65`
- `archive` when:
  - `times_used >= 10`
  - `quality_score < 0.45`
- `consider_for_next_core_version` when:
  - `times_used >= 20`
  - `quality_score >= 0.80`
  - `stability_score >= 0.75`
  - `relevance_score >= 0.80`
  - no high-severity risk flags are present
- `keep_active` when the prompt has enough data but does not meet any stronger
  lifecycle threshold

## Coverage recommendations

The optimizer can also flag coverage gaps with
`generate_more_exploratory_candidates`.

The default coverage rules are intentionally simple and deterministic:

- at least `1` active prompt per bucket
- at least `1` active prompt per sector-and-bucket slice
- at least `10` total uses per bucket
- at least `10` total uses per sector-and-bucket slice

These thresholds are configurable at call time, but the module never uses model
calls to make the decision.

## Governance

- The optimizer is admin-facing only.
- The optimizer does not mutate prompt sets or prompt-library rows.
- The optimizer never auto-promotes prompts into core.
- A `consider_for_next_core_version` recommendation is only a review signal.
- Any future core adoption must create a new prompt-set version such as
  `core_v2`.
- Existing versions such as `core_v1` must remain immutable and must not be
  silently edited in place.
- Diagnostic or exploratory recommendations must not change the AI Visibility
  Score, which remains derived from core prompts only.

