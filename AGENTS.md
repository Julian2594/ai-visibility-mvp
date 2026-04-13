# AGENTS.md

## Product
This repository is a multi-user SaaS web app for measuring how visible a website, service, product, or brand is in ChatGPT-style recommendation prompts.

## End-user flow
1. Visitor lands on a public homepage.
2. User signs in with a magic link.
3. User creates a project.
4. App suggests competitors.
5. User accepts or edits suggested competitors and can add more manually.
6. User clicks Run analysis.
7. App generates hidden prompts in the background from rule files.
8. App runs analysis and stores results.
9. User views dashboard and run history.

## User-facing routes
- /
- /dashboard
- /projects
- /projects/[id]
- /runs
- /runs/[id]
- /settings

## Internal architecture
- config/prompt-rules/base.json
- config/prompt-rules/website.json
- config/prompt-rules/service.json
- config/prompt-rules/product.json
- config/prompt-rules/brand.json
- lib/prompt-engine.ts
- lib/competitor-suggester.ts
- lib/analysis-engine.ts

## Database tables
- profiles
- projects
- competitors
- analysis_runs
- analysis_items

## Project rules
- Users must not see or edit prompts in the normal UI.
- Prompt generation must happen server-side only.
- Prompt-generation rules must live in config/prompt-rules and not be hard-coded in React components.
- Every analysis run must save:
  - the exact generated prompts
  - the prompt bucket
  - the prompt rules version
  - a project snapshot
- Competitor suggestion must happen after project creation and before analysis.
- Users can accept suggested competitors and add more manually.
- All OpenAI calls must happen server-side only.
- Never expose OPENAI_API_KEY in client-side code.
- Never expose SUPABASE_SERVICE_ROLE_KEY in client-side code.
- Use Structured Outputs whenever parsing model results.
- Keep the UI simple and professional.
- Do not add billing, teams, Stripe, or recommendations in this MVP.

## Metrics
- mention_rate = percentage of prompts where the target is mentioned
- average_rank = average of target rank positions when mentioned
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
- citation_rate = percentage of prompts where at least one relevant source URL is present
- competitor_share = average number of competitors mentioned per prompt
- visibility_score = round(100 * (0.5 * mention_rate + 0.3 * average_rank_score + 0.2 * citation_rate))

## Definition of done
A task is done only when:
- the feature works end to end
- npm run lint passes
- npm run build passes
- docs are updated if behavior changed

## How to work in this repo
For every task:
- read AGENTS.md first
- explain the plan briefly
- make the smallest safe change
- prefer existing project patterns over inventing new ones
- do not ask unnecessary follow-up questions
- if blocked, choose the simplest reasonable assumption and continue
- always say exactly which files changed