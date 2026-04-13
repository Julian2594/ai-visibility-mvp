# MVP Plan

## Summary

This project will evolve from the current Next.js + Supabase starter into a multi-user SaaS for measuring how visible a website, service, product, or brand is in ChatGPT-style recommendation prompts.

Key product requirements for the MVP:

- Keep Supabase for authentication, sessions, and row-level security.
- Support the main user flow from landing page to project creation, competitor setup, analysis, and reporting.
- Keep prompt generation hidden from the normal UI.
- Store prompt rules in server-side config files so they are easy to change later.
- Keep all OpenAI calls server-side only.

## Phase 1. Schema + RLS

**Goal**

Create the core database tables and protect them so each user can only access their own records.

**Main files likely to change**

- `supabase/migrations/*`
- generated database types file
- `.env.example`
- small Supabase helper files if database typing or server access needs updates

**Done criteria**

- Tables exist for `profiles`, `projects`, `competitors`, `analysis_runs`, and `analysis_items`.
- Every row is scoped to the correct authenticated user.
- Row-level security policies prevent users from reading or writing another user’s data.
- `analysis_runs` stores the exact generated prompts, prompt bucket, prompt rules version, and a project snapshot.
- Local development can apply the migrations cleanly.

**Beginner-friendly explanation**

This phase builds the app’s storage and safety rules. Think of it as setting up labeled folders for each customer and putting locks on those folders so people only see their own data.

## Phase 2. Landing Page + Auth Shell

**Goal**

Replace the starter demo UI with a real product homepage, magic-link sign-in flow, and a reusable signed-in layout.

**Main files likely to change**

- `app/page.tsx`
- `app/layout.tsx`
- `app/auth/login/page.tsx`
- `components/login-form.tsx`
- `components/auth-button.tsx`
- `proxy.ts`

**Done criteria**

- The public homepage clearly explains the product.
- Users can request a magic link with their email address.
- Magic-link sign-in redirects users into the authenticated app successfully.
- Private routes redirect unauthenticated visitors to the login page.
- Starter-kit branding and tutorial content are removed from the main app flow.

**Beginner-friendly explanation**

This phase changes the project from a generic starter into a real product entrance. Instead of passwords, users enter their email and receive a secure sign-in link.

## Phase 3. Projects CRUD

**Goal**

Allow users to create, view, update, and remove or archive projects for a website, service, product, or brand.

**Main files likely to change**

- `app/projects/page.tsx`
- `app/projects/[id]/page.tsx`
- shared project form and list components
- authenticated server actions or route handlers for project mutations

**Done criteria**

- Users can create a project with the fields needed for later analysis.
- `/projects` lists the signed-in user’s projects only.
- `/projects/[id]` shows a single project and allows editing.
- Projects can be archived or deleted in a way that matches the chosen product behavior.
- Validation prevents incomplete or invalid project creation.

**Beginner-friendly explanation**

Projects are the main items users care about. A project is the thing being measured, like a brand or product, and this phase gives users the screens to manage those records.

## Phase 4. Competitor Suggestion Flow

**Goal**

Suggest likely competitors after project creation, then let users accept, edit, remove, and add competitors manually before running analysis.

**Main files likely to change**

- `lib/competitor-suggester.ts`
- project detail UI for competitor management
- authenticated mutation handlers for competitor updates
- server-only AI helper code if AI is used for suggestions

**Done criteria**

- Competitor suggestions happen after a project is created.
- Suggestions are generated server-side only.
- Users can accept suggestions, delete unwanted suggestions, and add their own competitors manually.
- The project detail flow makes it clear when competitor setup is complete.
- Analysis cannot start until the competitor step is complete.

**Beginner-friendly explanation**

Instead of making users think of every competitor from scratch, the app gives them a smart first draft. They can then clean it up before analysis begins.

## Phase 5. Hidden Prompt Rules

**Goal**

Generate prompts automatically in the background using editable config files, while keeping prompt details hidden from the normal UI.

**Main files likely to change**

- `config/prompt-rules/base.json`
- `config/prompt-rules/website.json`
- `config/prompt-rules/service.json`
- `config/prompt-rules/product.json`
- `config/prompt-rules/brand.json`
- `lib/prompt-engine.ts`

**Done criteria**

- Prompt rules live in config files instead of React components.
- Prompt generation works for each project type.
- Prompt generation runs server-side only.
- Normal users cannot see or edit prompts in the app UI.
- The prompt rules version can be stored with each analysis run.

**Beginner-friendly explanation**

This phase creates the hidden question generator. The questions come from config files so future changes are easy, but users never have to deal with prompt internals in the normal product experience.

## Phase 6. Analysis Engine

**Goal**

Run hidden prompts server-side, parse structured model outputs, save prompt-level results, and compute summary metrics for each run.

**Main files likely to change**

- `lib/analysis-engine.ts`
- server action or route handler for starting an analysis run
- database write helpers
- server-only OpenAI utility
- optional background-processing route or job helper

**Done criteria**

- Clicking Run analysis creates an `analysis_runs` record.
- The run stores exact prompts, prompt bucket, prompt rules version, and project snapshot data.
- Prompt-level results are saved to `analysis_items`.
- Structured Outputs are used when parsing model results.
- Metrics are calculated correctly for `mention_rate`, `average_rank`, `citation_rate`, `competitor_share`, and `visibility_score`.
- Failed runs are marked clearly and do not leave partial data in a confusing state.

**Beginner-friendly explanation**

This is the engine room of the product. It quietly asks the generated questions, reads the answers in a strict format, and turns them into numbers the user can understand.

## Phase 7. Runs Pages

**Goal**

Give users a way to browse past analyses and inspect details for a single run.

**Main files likely to change**

- `app/runs/page.tsx`
- `app/runs/[id]/page.tsx`
- run list and run detail components
- shared formatting helpers for dates, statuses, and metrics

**Done criteria**

- `/runs` shows a signed-in user’s analysis history only.
- Each run shows useful status and summary information.
- `/runs/[id]` shows the selected run’s metrics, evidence, project snapshot, and timing.
- Prompt-edit controls are not exposed in the normal UI.
- Empty states and loading states are handled clearly.

**Beginner-friendly explanation**

Users need a history page so their work feels saved and trustworthy. This phase adds the report list and the single-report detail page.

## Phase 8. Dashboard

**Goal**

Create a signed-in dashboard that summarizes the latest visibility performance across projects and recent runs.

**Main files likely to change**

- `app/dashboard/page.tsx`
- dashboard card, table, and summary components
- shared metric helpers used by dashboard and runs pages

**Done criteria**

- `/dashboard` shows high-level visibility metrics for the signed-in user.
- Users can quickly see recent projects and recent runs.
- Empty states make sense for new users who have not created data yet.
- Dashboard links point naturally into `/projects` and `/runs`.
- The page is simple, professional, and easy to scan.

**Beginner-friendly explanation**

The dashboard is the home base after sign-in. It gives users the quick answer to “How am I doing?” without making them dig through every page.

## Phase 9. Deployment

**Goal**

Prepare the project for production deployment with safe environment setup and clear documentation.

**Main files likely to change**

- `README.md`
- `.env.example`
- hosting configuration if needed
- deployment docs under `docs/`

**Done criteria**

- Required environment variables are documented clearly.
- Auth redirect URLs are documented and work in production.
- Server-only keys stay on the server and are never exposed in client code.
- Build and lint pass in the deployment target environment.
- A developer can follow the docs and deploy the app without guessing missing steps.

**Beginner-friendly explanation**

This phase is about turning a working local app into a safely deployable product. Good deployment docs make the project easier to run and maintain.

## Phase 10. Daily Cron

**Goal**

Add a daily scheduled job that reruns analysis for active projects or processes queued work automatically.

**Main files likely to change**

- hosting cron configuration
- protected cron route or scheduled job handler
- scheduling helpers
- deployment docs for cron setup

**Done criteria**

- A daily scheduled trigger runs successfully.
- Only trusted server-side infrastructure can invoke the cron job.
- Cron-created runs are saved and visible in run history.
- Manual and scheduled runs can be distinguished in stored data or UI labels.
- Errors are logged clearly enough for debugging failed scheduled runs.

**Beginner-friendly explanation**

Cron is just an automatic timer. It lets the app refresh analysis every day so users keep getting updated visibility data without clicking a button themselves.

## Whole-MVP Acceptance Checks

- Magic-link auth works end to end and private routes stay private.
- Each user sees only their own projects, competitors, runs, and dashboard data.
- Prompt text stays server-side only and is never editable in the normal UI.
- All OpenAI calls happen on the server and use Structured Outputs for parsing.
- Competitor suggestion happens after project creation and before analysis.
- `npm run lint` passes.
- `npm run build` passes.

## Assumptions And Defaults

- Supabase magic-link auth is the primary sign-in method.
- The App Router + Supabase SSR starter remains the base architecture.
- Server components are preferred for reads, and server actions or route handlers are preferred for writes.
- Prompt rules are stored as JSON under `config/prompt-rules`.
- Each analysis run stores the prompt rules version used at that time.
- Vercel + Supabase is the default deployment target unless a later requirement changes that.
- `docs/mvp-plan.md` is the first project-specific document in the new `docs/` directory.
