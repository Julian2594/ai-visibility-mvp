# Prompt Rules

This app generates hidden analysis prompts on the server from JSON rule files in `config/prompt-rules`.

## Active legacy core_v1 scaffolding

The compatibility-preserving legacy `core_v1` pack is the historical Singapore SME 10-prompt rule scaffold:

- `config/prompt-rules/base.json`
- `config/prompt-rules/geo/singapore.json`
- `config/prompt-rules/sectors/*.json`

`lib/prompt-rule-loader.ts` is the canonical loader for these files. `lib/prompt-engine.ts` now re-exports the runtime generation helpers from that loader so prompt rendering and prompt-library import stay aligned.

The older target-type files:

- `config/prompt-rules/website.json`
- `config/prompt-rules/service.json`
- `config/prompt-rules/product.json`
- `config/prompt-rules/brand.json`

are legacy leftovers and are not the active source for the restored 10-prompt `core_v1` pack.

## How generation works

The loader validates:

- `base.json` for the shared version, bucket layout, prompt count, and geo rule file
- `geo/singapore.json` for geo scope templates and default location context
- each file in `sectors/` for its 10 ordered prompt templates and targeting metadata

At runtime, one sector pack is selected from `project.sector_key` when available, otherwise a deterministic fallback is used from `target_type`.

The current restored legacy pack requires exactly 10 prompts per sector file across 8 buckets:

- `best_options`
- `nearby_local`
- `alternatives_compare`
- `price_value`
- `trust_reviews`
- `use_case`
- `urgent_availability`
- `audience_fit`

## How project fields are used

The rendered prompt pack is still server-side only. The loader uses:

- `sector_key` to select the sector scaffold when provided
- `category`, `market`, `country`, and `description` to resolve prompt placeholders
- `primary_location` and `service_areas` to resolve `near me` and district-style geo phrases

If fields are blank, the loader falls back to the sector and geo defaults stored in the rule files.

Each rendered prompt includes:

- `prompt_key`
- `prompt_bucket`
- `prompt_text`
- `topic_key`
- `topic_label`
- `persona_key`
- `geo_scope`
- `intent_stage`
- `rule_version`

The normal UI should not display these prompts.

## Legacy core_v1 import

`prepareLegacyCoreV1ImportPlan()` loads every sector file and prepares:

- one compatibility-preserving `prompt_sets` record for `core_v1`
- one `prompt_library` record per imported legacy prompt template
- deterministic `prompt_set_items` membership for all imported prompts

Imported prompt-library rows use:

- `source_type = 'legacy_rule_file'`
- `lifecycle_status = 'active'`
- `is_core = true`
- `is_active = true`
- `core_prompt_set_version = 'core_v1'`

The import stores the template text from the rule file, not a project-specific rendered prompt. Metadata captures the exact source rule files, versions, prompt key, topic labels, and compatibility context.

Prompt hashes are derived from normalized prompt text plus stable legacy metadata such as:

- `sector_key`
- `prompt_bucket`
- `geo_scope`
- `geo_name`
- `persona_key`
- `intent_stage`
- `core_prompt_set_version`

That keeps the import idempotent and auditable.

## How to import legacy core_v1

Run:

```bash
npm run seed:legacy-core-v1
```

Required environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

The seed is idempotent:

- prompt-library rows are upserted by `prompt_hash`
- prompt-set membership rows are upserted by `(prompt_set_id, prompt_library_id)`

## Prompt storage modules

The V3 storage helpers live in:

- `lib/prompt-library.ts`
- `lib/prompt-set-manager.ts`

These server-side modules are the application entry points for approved prompt
memory and versioned prompt-set selection. They are intentionally written to
accept an injected Supabase client so jobs and route handlers can supply the
appropriate server-side client without moving prompt storage into the browser.

Current guardrails in those modules:

- approved prompt-library creation blocks duplicate `prompt_hash` values
- prompt text can only be edited before the prompt has been used
- archiving and reactivation update both `lifecycle_status` and `is_active`
- run-plan assembly defaults to legacy `core_v1` when no core version is provided
- `AI Visibility Score` eligibility only returns prompts from the `core` set where `counts_toward_visibility_score = true`

## Local inspection helper

Use the local helper to print sample prompts without touching the product UI:

```bash
npm run inspect:prompts
```

The helper uses the same `lib/prompt-engine.ts` code path as the app, so its output stays aligned with production prompt generation.
