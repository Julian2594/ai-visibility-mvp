# AGENTS.md

## Product
This repository is a multi-user SaaS web app for measuring how visible a website, service, product, or brand is in ChatGPT-style recommendation prompts.

The product is evolving from the AI SEO MVP into a client-ready Full V3 AI SEO prompt engine with prompt memory, prompt versioning, prompt optimization, KPI evaluation, and auditable scoring.

## Client-facing product
The customer-facing UI must stay simple and expose exactly these six sections:
1. AI Visibility Score
2. Search Intent Breakdown
3. Competitor Comparison
4. Recommendation Quality
5. Citation & Evidence Strength
6. Growth Opportunities

Do not add extra top-level client-facing report sections without an explicit product decision.

Normal client-facing pages must not show internal terms like:
- Core Prompt Set
- Diagnostic Prompt Set
- Exploratory Prompt Set
- Prompt Library
- Prompt Candidates
- Prompt Performance Rollups
- Prompt Optimizer
- KPI Evaluation Engine
- Scoring Engine

Normal client-facing pages must not show these labels:
- Benchmark AI Visibility Score
- Expanded Visibility Score
- Experimental Discovery Insights

## End-user flow
1. Visitor lands on a public homepage.
2. User signs in with a magic link.
3. User creates a project.
4. App suggests competitors.
5. User accepts or edits suggested competitors and can add more manually.
6. User clicks Run analysis.
7. App generates hidden prompts in the background from server-side rule files and prompt-system configuration.
8. App runs core, diagnostic, and exploratory analysis as needed and stores the full audit trail.
9. App computes the AI Visibility Score from core prompts only.
10. User views dashboard, run history, and the six client-facing report sections.

## User-facing routes
- /
- /dashboard
- /projects
- /projects/[id]
- /runs
- /runs/[id]
- /settings

## Current repo foundation
These existing files and areas are important reference points and should usually be inspected before changing behavior:
- app/
- components/
- config/prompt-rules/base.json
- config/prompt-rules/website.json
- config/prompt-rules/service.json
- config/prompt-rules/product.json
- config/prompt-rules/brand.json
- lib/prompt-engine.ts
- lib/competitor-suggester.ts
- lib/analysis-engine.ts
- lib/analysis-results.ts
- lib/openai-client.ts
- database/001_init.sql

## Internal V3 architecture
The Full V3 system includes these internal concepts:
- Core Prompt Set
- Diagnostic Prompt Set
- Exploratory Prompt Set
- Prompt Library
- Prompt Candidates
- Prompt Performance Rollups
- Prompt Optimizer
- KPI Evaluation Engine
- Scoring Engine

These terms are for internal engineering, data, jobs, admin, and documentation only. Do not surface them in the normal client-facing UI.

## Current database tables
The current schema includes:
- profiles
- projects
- competitors
- analysis_runs
- analysis_items

Keep legacy data compatible during rollout. New V3 storage is allowed, but existing data in these tables must remain readable and usable.

## Product rules
- Users must not see or edit prompts in the normal UI.
- Prompt generation must happen server-side only.
- Prompt-generation rules must live in config/prompt-rules or other server-side prompt configuration, not be hard-coded in React components.
- Competitor suggestion must happen after project creation and before analysis.
- Users can accept suggested competitors and add more manually.
- All OpenAI calls must happen server-side only.
- Never expose OPENAI_API_KEY in client-side code.
- Never expose SUPABASE_SERVICE_ROLE_KEY in client-side code.
- Use Structured Outputs whenever parsing model results.
- Keep the UI simple and professional.
- Do not add billing, teams, Stripe, or generic recommendation features outside the visibility-analysis product scope.

## V3 scoring and auditability rules
- The AI Visibility Score must only use core prompts.
- Diagnostic and exploratory prompts may support Search Intent Breakdown, Competitor Comparison, Recommendation Quality, Citation & Evidence Strength, and Growth Opportunities, but must never silently change the main score.
- Never allow diagnostic or exploratory prompts to affect the AI Visibility Score.
- Store prompt versions explicitly.
- Store evaluator versions explicitly.
- Store prompt lineage so every score can be audited later.
- Treat prompt text as immutable once used in an analysis.
- Every analysis run must save:
  - the exact generated prompts
  - the prompt bucket or prompt set classification
  - the prompt rules version
  - the prompt version
  - the evaluator version
  - the scoring version when scoring logic changes
  - prompt lineage metadata needed to trace a score back to its source prompts
  - a project snapshot
- Future core prompt upgrades must happen through explicit new versions such as core_v2, never by silently editing core_v1.
- If parsing, scoring, provider, evaluator, or prompt-selection logic fails, do not create silent fallbacks. Fail explicitly, log clearly, and preserve auditability.

## Engineering rules
- Inspect existing code before changing it.
- Follow the existing Next.js App Router, TypeScript, Supabase SQL, testing, and file naming conventions.
- Prefer small, reviewable changes.
- Prefer existing project patterns over inventing new ones.
- Do not introduce new production dependencies unless clearly justified.
- Do not call external AI APIs in unit tests. Use mocks and fixtures.
- Keep server/client boundaries explicit.
- Preserve legacy data compatibility during V3 rollout work.
- When changing scoring, prompt selection, or evaluator behavior, make version changes explicit instead of mutating behavior in place.

## Metrics
- mention_rate = percentage of core prompts where the target is mentioned
- average_rank = average of target rank positions when mentioned across core prompts
- rank_score_per_prompt:
  - rank 1 = 1.0
  - rank 2 = 0.9
  - rank 3 = 0.8
  - rank 4 = 0.7
  - rank 5 = 0.6
  - rank 6 = 0.5
  - rank 7 = 0.4
  - rank 8 = 0.3
  - rank 9 = 0.2
  - rank 10 = 0.1
  - null or > 10 = 0
- average_rank_score = average of rank_score_per_prompt across core prompts
- citation_rate = percentage of core prompts where at least one relevant source URL is present
- competitor_share = average number of competitors mentioned per core prompt
- visibility_score = round(100 * (0.5 * mention_rate + 0.3 * average_rank_score + 0.2 * citation_rate))
- AI Visibility Score = the client-facing name for visibility_score and must be derived from core prompts only

## Definition of done
A task is done only when:
- the feature works end to end
- npm run lint passes
- npm run build passes
- docs are updated if behavior changed
- versioning and auditability rules are preserved when the task touches prompts, evaluators, scoring, or run storage

## How to work in this repo
For every task:
- read AGENTS.md first
- inspect the relevant existing code before changing it
- explain the plan briefly
- make the smallest safe change
- prefer existing project patterns over inventing new ones
- do not ask unnecessary follow-up questions
- if blocked, choose the simplest reasonable assumption and continue
- always say exactly which files changed
