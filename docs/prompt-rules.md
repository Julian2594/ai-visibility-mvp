# Prompt Rules

This app generates hidden analysis prompts on the server from JSON rule files in `config/prompt-rules`.

## Which files matter

- `config/prompt-rules/base.json` defines the shared version, the bucket layout, and the exact prompt count.
- `config/prompt-rules/website.json` adds defaults for website projects.
- `config/prompt-rules/service.json` adds defaults for service projects.
- `config/prompt-rules/product.json` adds defaults for product projects.
- `config/prompt-rules/brand.json` adds defaults for brand projects.

## How generation works

When a project needs prompts, the engine reads `base.json` and the JSON file that matches the project's `target_type`.

The engine then creates one merged rule set:

- `base.json` supplies the shared bucket structure and `rule_version`
- the target-type file supplies the default audience, default use cases, and extra guidance for that kind of project

The current base rules require exactly 8 prompts per run, so the engine validates that count and throws an error if the rule files drift away from that contract.

## How project fields are used

The engine uses these project fields to fill placeholders in the templates:

- `target_type` selects which target-specific rule file to merge with the base rules
- `category` fills prompts like "best {category} options"
- `market` fills prompts like "top {category} solutions in {market}"
- `country` fills the geo bucket
- `description` is used as a fallback signal to infer a category or audience when the explicit fields are missing

Safe fallbacks are applied when a field is blank:

- missing `category` falls back to a target-type label like `services` or `products`
- missing `market` falls back to the project's country market or `the broader market`
- missing `country` falls back to `my country`
- missing audience/use-case details fall back to the target-type defaults from the JSON rules

## What the engine returns

Each generated prompt includes:

- `prompt_key`
- `prompt_bucket`
- `prompt_text`
- `rule_version`

The normal UI should not display these prompts. They are intended for server-side analysis and storage only.

## Rule versioning

`rule_version` comes from `config/prompt-rules/base.json`.

If you change any prompt-rule file and want future runs to clearly record that change, bump the `version` in `base.json` before running new analyses.

## Local inspection helper

Use the local helper to print sample prompts without touching the product UI:

```bash
npm run inspect:prompts
```

You can also inspect one target type at a time:

```bash
node --no-warnings scripts/print-generated-prompts.mjs website
node --no-warnings scripts/print-generated-prompts.mjs service
node --no-warnings scripts/print-generated-prompts.mjs product
node --no-warnings scripts/print-generated-prompts.mjs brand
```

The helper uses the same `lib/prompt-engine.ts` code path as the app, so its output should stay aligned with production prompt generation.
