# Core Prompt Set Governance

This document explains how the project should manage future core prompt set
versions such as `core_v2`.

It is written to make one rule very clear:

- the AI Visibility Score always remains a core-only score

Diagnostic, exploratory, and optimizer workflows can help the product improve,
but they must not silently change the main score.

## Why this matters

The Full V3 system is designed to be auditable.

That means we need to be able to answer simple questions later:

- Which core prompts produced this score?
- Which version of the core prompt set was used?
- Did this score come from the legacy core set or a newer one?
- Was a prompt suggestion only a recommendation, or was it formally approved?

If core prompts could change silently, those questions would become impossible
to answer with confidence.

## What `core_v1` means

`core_v1` is the compatibility-preserving legacy core prompt set.

Use that phrase deliberately:

- it is the baseline core set that preserves continuity with earlier runs
- it exists so historical scores remain understandable
- it must stay stable after it has been used in production

In practical terms, `core_v1` is not a draft that can be quietly improved over
time. Once it is in use, it is a fixed version.

## Non-negotiable rules

- `core_v1` must never be silently edited.
- Any improved future core set must be created as an explicit new version such
  as `core_v2`.
- Historical runs must never be rewritten to pretend they used a newer core
  set.
- The AI Visibility Score must always be calculated from core prompts only.
- Diagnostic and exploratory prompts may support other report sections, but they
  must not change the AI Visibility Score.
- Optimizer output is a recommendation, not an automatic core change.

These rules protect score continuity, client trust, and auditability.

## How future core versions should work

When the team wants to improve the main scoring prompt set, the correct process
is to create a new named version such as `core_v2`.

That means:

- keep `core_v1` unchanged
- define the new candidate core set separately
- store the new version explicitly
- run comparisons before making it the default

Do not "upgrade" `core_v1` by editing its prompt text in place. If the content
changes in a meaningful way, the version name must change too.

## What the optimizer is allowed to do

The prompt optimizer can help identify strong prompts for future consideration.

That is useful, but its role must stay limited:

- it can recommend prompts for future core consideration
- it can help rank or summarize promising candidates
- it cannot directly place a prompt into the active core set
- it cannot silently change the prompts behind the AI Visibility Score

In short, the optimizer can suggest. It cannot decide.

## Admin review is required

Before any prompt enters a future core set, admin review is required.

That review should confirm at least these points:

- the prompt is appropriate for the intended sector or analysis scope
- the prompt improves coverage or quality without breaking methodology
- the prompt does not create hidden score drift
- the prompt has enough evidence behind it to justify inclusion
- the prompt change is documented as part of a new core version

No prompt should become part of `core_v2` or any later core set just because an
optimizer flagged it as promising.

## Application guardrails

The codebase now enforces part of this policy directly:

- prompts that still belong to an active core prompt set cannot be archived or
  reactivated through the normal prompt-library admin actions
- an active core prompt set cannot have membership changed in place after that
  version has already been used in runs
- any prompt added to a core prompt set must already be marked as a core prompt
  and must carry the same `core_prompt_set_version` as the set it joins

These checks are meant to stop silent score-path changes before they reach
production. If the core methodology needs to change, create a new core prompt
set version instead of mutating the old one.

## Historical runs must stay truthful

Every historical run must remain tied to the exact core prompt set version that
was actually used at the time.

This means:

- a run scored with `core_v1` must keep showing `core_v1`
- a later release of `core_v2` does not retroactively change older runs
- old scores must not be recalculated and relabeled as if they came from the
  newer core set unless there is an explicit separate re-run

The system should preserve history, not rewrite it.

## Switching the default core set

Changing the default core set is a product and methodology change, not a silent
maintenance task.

Before switching the default from `core_v1` to `core_v2`, the team should:

- compare the two versions carefully
- document the reasoning for the change
- publish clear release notes
- publish clear client-facing methodology notes

Those notes should explain, in plain language, that the scoring baseline has
been updated and that future runs may use a newer core prompt set version.

## How to compare `core_v1` and `core_v2`

Comparison should happen carefully before any default switch.

At a minimum, the review should look at:

- whether `core_v2` improves prompt quality or coverage
- whether score changes are expected and explainable
- whether results remain stable enough for client reporting
- whether clients need guidance for interpreting differences between versions

The goal is not simply to make prompts "better." The goal is to improve the
core set without creating confusing or unjustified score changes.

## Simple decision rule

Use this quick rule when deciding what to do:

- if a prompt change could affect the AI Visibility Score, it belongs in a new
  explicit core version such as `core_v2`
- if it is only a recommendation, experiment, diagnostic improvement, or
  exploratory idea, it must stay outside the active core score path until it is
  formally reviewed and versioned

## Summary

`core_v1` is the stable legacy baseline.

Future improvements are allowed, but they must be introduced through explicit
new versions such as `core_v2`, with admin review, careful comparison, release
notes, and client-facing methodology notes.

Most importantly, the AI Visibility Score remains a core-only score, and it must
never be changed by silent prompt edits or optimizer recommendations.
