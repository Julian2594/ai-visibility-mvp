# Prompt Templates

This directory stores versioned, server-side prompt templates used by the Full V3 analysis pipeline. These files are internal implementation assets, not client-facing product labels or UI copy.

## Template Types

- `generators/customer-search-simulation-v1.md`: generates customer search simulations that can be sent to AI answer engines.
- `evaluators/kpi-evaluator-v1.md`: defines the internal KPI Evaluation Engine prompt for extracting structured KPI inputs from AI answers.

## Governance

- Customer search simulations are natural-language prompts sent to AI answer engines. They are not SEO keywords and they are not shown as editable prompts in the normal product UI.
- Exploratory prompt generation uses `generators/customer-search-simulation-v1.md` to produce candidate prompts that are stored in `prompt_generation_jobs` and `prompt_candidates` for review. These candidates are never inserted directly into the prompt library or core prompt set during generation.
- The KPI Evaluation Engine is an internal parsing layer. It extracts structured facts from AI answers, but it is not the final scoring authority.
- The final AI Visibility Score is calculated by deterministic application code using stored KPI inputs and versioned scoring logic.
- Core prompts feed the main AI Visibility Score.
- Diagnostic and exploratory prompts support insight sections and Growth Opportunities only. They must never change the main AI Visibility Score.
- Prompt and evaluator versions are immutable once they have been used in an analysis run.
- When behavior changes, create a new explicit versioned file such as `customer-search-simulation-v2.md` or `kpi-evaluator-v2.md` instead of editing a historical version in place.
- Templates must keep placeholder variables in double curly braces so runtime systems can inject project-specific context later.

## Versioning Expectations

- Treat each template file as an auditable artifact with a stable filename-based version.
- Keep prompt text immutable once a version has been used.
- Record the prompt version, evaluator version, and scoring version alongside run data so historical AI Visibility Score calculations remain explainable.
