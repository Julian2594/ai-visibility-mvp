# Prompt Candidate Review Workflow

This document describes the internal Full V3 workflow for exploratory prompt candidates before they become trusted prompt-library rows.

## Goals

- exploratory prompts must not become trusted prompts automatically
- every candidate must pass deterministic validation first
- every candidate must then pass explicit review
- promotion must preserve auditability
- promoted AI-generated prompts must stay non-core by default
- AI Visibility Score must remain core-only

## Validation flow

`lib/prompt-candidate-validator.ts` is responsible for deterministic validation before review.

For each candidate, the validator:

- parses generated candidate JSON with the existing exploratory-candidate contract
- normalizes top-level targeting from candidate metadata
- computes a stable `candidate_hash`
- validates `prompt_bucket`
- validates sector and geo targeting metadata
- checks that top-level targeting stays aligned with `metadata.targeting`
- rejects target brand leakage
- rejects target domain leakage
- rejects competitor brand leakage
- rejects competitor domain leakage
- rejects any exact website or domain mention
- rejects SEO, AI SEO, visibility, and citation-analysis wording
- rejects duplicates already present in `prompt_candidates` or `prompt_library`
- rejects prompts that are too vague
- rejects prompts that are too narrow when deterministic heuristics can identify that safely
- writes explicit `validation_status` and `validation_errors` back to `prompt_candidates`

Validation does not silently repair invalid candidates. Errors stay visible on the candidate row for later audit and review.

## Review flow

`lib/prompt-candidate-review.ts` is responsible for explicit human-style review decisions.

The review service supports:

- approve candidate
- reject candidate with a required reason
- promote approved and valid candidate into `prompt_library`
- archive candidate
- archive promoted prompt-library row when needed

Review guardrails:

- invalid candidates cannot be approved
- invalid candidates cannot be promoted
- candidates must be explicitly approved before promotion
- already promoted candidates cannot be promoted again
- duplicate `prompt_hash` promotion into `prompt_library` is blocked explicitly

## Promotion rules

Promotion creates a new immutable `prompt_library` row with:

- `source_type = 'prompt_candidate'`
- `lifecycle_status = 'approved'`
- `is_core = false`
- `core_prompt_set_version = null`

Promotion also stamps audit metadata showing that the promoted prompt:

- came from prompt-candidate review
- defaults to `counts_toward_visibility_score = false`
- requires a future explicit core-set version workflow before it can ever become core

The promotion workflow does not add the promoted prompt to a core prompt set and does not create score-bearing membership by default.

## AI Visibility Score safety rule

Promoted candidates are not core by default, and they do not count toward AI Visibility Score by default.

Any future move of a promoted prompt into the main score path must happen through a separate explicit core prompt-set version workflow such as `core_v2`. Promotion from candidate review alone is never enough.
