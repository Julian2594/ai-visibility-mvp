import { readFileSync } from "node:fs";
import path from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  createPromptCandidateValidator,
  parsePromptCandidateRecordRow,
  type PreparedPromptCandidateInput,
  type PromptCandidateStorageClient,
  type PromptCandidateValidationContext,
} from "./prompt-candidate-validator.ts";
import type { CompetitorRecord, ProjectRecord } from "./projects.ts";
import {
  PROMPT_BUCKETS,
  PROMPT_GENERATION_JOB_STATUSES,
  PROMPT_GENERATION_JOB_TYPES,
  PROMPT_TARGET_TYPES,
  type PromptBucket,
  type PromptCandidate,
  type PromptGenerationJob,
  type PromptGenerationJobStatus,
  type PromptGenerationJobType,
  type PromptSetVersion,
  type PromptTargetType,
} from "./prompt-v3-domain.ts";

type JsonObject = Record<string, unknown>;
type QueryError = { message?: string } | null;

type SupabaseMaybeSingleResult<TData> = PromiseLike<{
  data: TData | null;
  error: QueryError;
}>;

type RawExploratoryPromptOutput = {
  prompt_text: string;
  prompt_bucket: PromptBucket;
  persona_key: string;
  intent_stage: string;
  geo_scope: string;
  geo_name: string;
  language_code: string;
  commercial_relevance: number;
  expected_signal_type:
    | "ranked_list"
    | "recommendations"
    | "comparison"
    | "citations"
    | "local_context"
    | "problem_advice";
  why_this_prompt_is_useful: string;
};

type RawExploratoryPromptResponse = {
  prompts: RawExploratoryPromptOutput[];
};

type ExistingPromptInput = {
  id?: string | null;
  prompt_text: string;
};

type NormalizedExistingPrompt = {
  id: string | null;
  prompt_text: string;
};

export type ExploratoryPromptGeneratorClient = Pick<SupabaseClient, "from">;

export type GenerateExploratoryPromptCandidatesInput = {
  project: ProjectRecord;
  competitors: readonly CompetitorRecord[];
  services?: readonly string[];
  personas?: readonly string[];
  existing_prompts?: readonly ExistingPromptInput[];
  prompt_buckets?: readonly PromptBucket[];
  sector_key?: string | null;
  geo_scope?: string | null;
  geo_name?: string | null;
  language_code?: string | null;
  analysis_run_id?: string | null;
  source_prompt_set_id?: string | null;
  source_prompt_set_version?: PromptSetVersion | null;
  generation_reason?: string | null;
  number_of_prompts?: number;
  model?: string | null;
};

export type GenerateExploratoryPromptCandidatesResult = {
  job: PromptGenerationJob;
  candidates: PromptCandidate[];
  raw_output_text: string;
  skipped_candidate_hashes: string[];
};

type StructuredResponseRequest = {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  schemaName: string;
  schema: {
    type: "object";
    properties: Record<string, unknown>;
    required: readonly string[];
    additionalProperties: boolean;
  };
  tools?: ReadonlyArray<Record<string, unknown>>;
};

type StructuredResponseDependency = <TParsed>(
  request: StructuredResponseRequest,
) => Promise<{
  rawOutputText: string;
  parsedOutput: TParsed;
}>;

type ExploratoryPromptGeneratorDependencies = {
  requestStructuredResponse: StructuredResponseDependency;
  loadTemplate: () => string;
  now: () => string;
};

type ResolvedGenerationInput = {
  project: ProjectRecord;
  competitors: readonly CompetitorRecord[];
  services: string[];
  personas: string[];
  existingPrompts: NormalizedExistingPrompt[];
  promptBuckets: PromptBucket[];
  sectorKey: string;
  geoScope: string;
  geoName: string;
  languageCode: string;
  analysisRunId: string | null;
  sourcePromptSetId: string | null;
  sourcePromptSetVersion: PromptSetVersion | null;
  generationReason: string | null;
  numberOfPrompts: number;
  model: string;
  targetBrandName: string;
  targetDomain: string | null;
};

type CandidatePersistenceResult = {
  candidate: PromptCandidate | null;
  skipped_candidate_hash: string | null;
  validation_errors: string[];
  is_valid: boolean;
};

const PROMPT_GENERATOR_TEMPLATE_PATH = path.join(
  process.cwd(),
  "prompts",
  "generators",
  "customer-search-simulation-v1.md",
);
const EXPLORATORY_PROMPT_GENERATOR_VERSION = "customer-search-simulation-v1";
const EXPLORATORY_PROMPT_SET_VERSION = "exploratory_v1" as const satisfies PromptSetVersion;
const EXPLORATORY_PROMPT_SOURCE_TYPE = "optimizer" as const;
const OPENAI_PROVIDER = "openai";
const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";
const DEFAULT_NUMBER_OF_PROMPTS = 10;
const GENERATED_PROMPT_SCHEMA = {
  type: "object",
  properties: {
    prompts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          prompt_text: { type: "string" },
          prompt_bucket: { type: "string", enum: [...PROMPT_BUCKETS] },
          persona_key: { type: "string" },
          intent_stage: {
            type: "string",
            enum: ["awareness", "consideration", "decision", "urgent"],
          },
          geo_scope: { type: "string" },
          geo_name: { type: "string" },
          language_code: { type: "string" },
          commercial_relevance: {
            type: "number",
            minimum: 0,
            maximum: 1,
          },
          expected_signal_type: {
            type: "string",
            enum: [
              "ranked_list",
              "recommendations",
              "comparison",
              "citations",
              "local_context",
              "problem_advice",
            ],
          },
          why_this_prompt_is_useful: { type: "string" },
        },
        required: [
          "prompt_text",
          "prompt_bucket",
          "persona_key",
          "intent_stage",
          "geo_scope",
          "geo_name",
          "language_code",
          "commercial_relevance",
          "expected_signal_type",
          "why_this_prompt_is_useful",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["prompts"],
  additionalProperties: false,
} as const;

function normalizeRequiredString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length ? normalized : null;
}

function normalizeStringArray(value: readonly string[] | undefined) {
  return Array.from(
    new Set(
      (value ?? [])
        .map((item) => normalizeOptionalString(item))
        .filter((item): item is string => Boolean(item)),
    ),
  );
}

function normalizeExistingPrompts(value: readonly ExistingPromptInput[] | undefined) {
  return (value ?? [])
    .map((prompt) => {
      const promptText = normalizeOptionalString(prompt.prompt_text);

      if (!promptText) {
        return null;
      }

      return {
        id: normalizeOptionalString(prompt.id),
        prompt_text: promptText,
      } satisfies NormalizedExistingPrompt;
    })
    .filter((prompt): prompt is NormalizedExistingPrompt => Boolean(prompt));
}

function readJsonObject(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return {} as JsonObject;
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value as JsonObject;
}

function readStringArray(value: unknown, label: string) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  return value.map((item, index) =>
    normalizeRequiredString(item, `${label}[${index}]`),
  );
}

function readOptionalLiteral<TValue extends string>(
  value: unknown,
  allowed: readonly TValue[],
  label: string,
) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  const normalized = normalizeRequiredString(value, label) as TValue;

  if (!allowed.includes(normalized)) {
    throw new Error(`${label} must be one of: ${allowed.join(", ")}.`);
  }

  return normalized;
}

function readRequiredLiteral<TValue extends string>(
  value: unknown,
  allowed: readonly TValue[],
  label: string,
) {
  const normalized = normalizeRequiredString(value, label) as TValue;

  if (!allowed.includes(normalized)) {
    throw new Error(`${label} must be one of: ${allowed.join(", ")}.`);
  }

  return normalized;
}

function formatSupabaseError(fallbackMessage: string, error: QueryError) {
  return error?.message ? `${fallbackMessage} ${error.message}` : fallbackMessage;
}

async function readSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  if (!data) {
    throw new Error(fallbackMessage);
  }

  return data;
}

function parsePromptGenerationJobRow(value: unknown): PromptGenerationJob {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Prompt generation job row must be an object.");
  }

  const row = value as Record<string, unknown>;

  return {
    id: normalizeRequiredString(row.id, "Prompt generation job row.id"),
    project_id: normalizeOptionalString(row.project_id),
    analysis_run_id: normalizeOptionalString(row.analysis_run_id),
    source_prompt_set_id: normalizeOptionalString(row.source_prompt_set_id),
    job_type: readRequiredLiteral(
      row.job_type,
      PROMPT_GENERATION_JOB_TYPES,
      "Prompt generation job row.job_type",
    ) as PromptGenerationJobType,
    status: readRequiredLiteral(
      row.status,
      PROMPT_GENERATION_JOB_STATUSES,
      "Prompt generation job row.status",
    ) as PromptGenerationJobStatus,
    sector_key: normalizeOptionalString(row.sector_key),
    target_type: readOptionalLiteral(
      row.target_type,
      PROMPT_TARGET_TYPES,
      "Prompt generation job row.target_type",
    ) as PromptTargetType | null,
    geo_scope: normalizeOptionalString(row.geo_scope),
    geo_name: normalizeOptionalString(row.geo_name),
    language_code: normalizeOptionalString(row.language_code),
    generator_version: normalizeOptionalString(row.generator_version),
    model_provider: normalizeOptionalString(row.model_provider),
    model_name: normalizeOptionalString(row.model_name),
    input_context: readJsonObject(
      row.input_context,
      "Prompt generation job row.input_context",
    ),
    raw_response:
      row.raw_response === null || typeof row.raw_response === "undefined"
        ? null
        : readJsonObject(
            row.raw_response,
            "Prompt generation job row.raw_response",
          ),
    output_summary: readJsonObject(
      row.output_summary,
      "Prompt generation job row.output_summary",
    ),
    validation_errors: readStringArray(
      row.validation_errors,
      "Prompt generation job row.validation_errors",
    ),
    error_message: normalizeOptionalString(row.error_message),
    created_at: normalizeRequiredString(
      row.created_at,
      "Prompt generation job row.created_at",
    ),
    completed_at: normalizeOptionalString(row.completed_at),
  };
}

function defaultLoadTemplate() {
  try {
    return readFileSync(PROMPT_GENERATOR_TEMPLATE_PATH, "utf8");
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown template read error.";

    throw new Error(
      `Could not read prompt generator template ${PROMPT_GENERATOR_TEMPLATE_PATH}: ${message}`,
    );
  }
}

function normalizeModelName(value: string | null | undefined) {
  const normalized = normalizeOptionalString(value);
  const configuredDefaultModel = normalizeOptionalString(
    process.env.OPENAI_DEFAULT_MODEL,
  );

  return normalized ?? configuredDefaultModel ?? DEFAULT_OPENAI_MODEL;
}

function normalizePromptBuckets(value: readonly PromptBucket[] | undefined) {
  const buckets = Array.from(
    new Set(
      (value ?? PROMPT_BUCKETS).map((bucket) =>
        readRequiredLiteral(bucket, PROMPT_BUCKETS, "prompt_buckets"),
      ),
    ),
  );

  return buckets as PromptBucket[];
}

function extractDomain(url: string | null | undefined) {
  const normalized = normalizeOptionalString(url);

  if (!normalized) {
    return null;
  }

  const candidates = normalized.includes("://")
    ? [normalized]
    : [`https://${normalized}`];

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      return parsed.hostname.replace(/^www\./i, "").toLowerCase();
    } catch {
      continue;
    }
  }

  return null;
}

function formatTemplateValue(value: string | null) {
  return value ?? "None provided";
}

function formatTemplateList(values: readonly string[]) {
  return values.length ? JSON.stringify(values) : "[]";
}

function fillTemplate(
  template: string,
  replacements: Record<string, string>,
) {
  const rendered = template.replace(/{{([a-z0-9_]+)}}/gi, (_, rawKey: string) => {
    const key = rawKey.trim();

    if (!Object.prototype.hasOwnProperty.call(replacements, key)) {
      throw new Error(
        `Prompt generator template placeholder {{${key}}} is missing a runtime value.`,
      );
    }

    return replacements[key];
  });

  const unresolvedPlaceholder = rendered.match(/{{([a-z0-9_]+)}}/i)?.[0];

  if (unresolvedPlaceholder) {
    throw new Error(
      `Prompt generator template contains an unresolved placeholder: ${unresolvedPlaceholder}.`,
    );
  }

  return rendered;
}

function normalizeComparableText(value: string | null | undefined) {
  return normalizeOptionalString(value)?.toLowerCase() ?? "";
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildExactTermPattern(term: string) {
  const normalized = normalizeComparableText(term);

  if (!normalized) {
    return null;
  }

  if (normalized.includes(".")) {
    return new RegExp(escapeRegExp(normalized), "i");
  }

  const fragments = normalized
    .split(/\s+/)
    .filter(Boolean)
    .map((fragment) => escapeRegExp(fragment));

  if (!fragments.length) {
    return null;
  }

  return new RegExp(
    `(^|[^a-z0-9])${fragments.join("\\s+")}([^a-z0-9]|$)`,
    "i",
  );
}

function hasAnyMatchingTerm(
  text: string,
  terms: ReadonlyArray<string | null | undefined>,
) {
  for (const term of terms) {
    const normalized = normalizeOptionalString(term);

    if (!normalized || normalized.length < 3) {
      continue;
    }

    const pattern = buildExactTermPattern(normalized);

    if (pattern?.test(text)) {
      return true;
    }
  }

  return false;
}

function buildPromptCandidateNotes(prompt: RawExploratoryPromptOutput) {
  const parts = [
    `Expected signal type: ${prompt.expected_signal_type}.`,
    `Commercial relevance: ${prompt.commercial_relevance.toFixed(2)}.`,
    normalizeOptionalString(prompt.why_this_prompt_is_useful),
  ].filter((part): part is string => Boolean(part));

  return parts.length ? parts.join(" ") : null;
}

function resolveGenerationInput(
  input: GenerateExploratoryPromptCandidatesInput,
) {
  const services = normalizeStringArray(input.services);
  const personas = normalizeStringArray(input.personas);
  const existingPrompts = normalizeExistingPrompts(input.existing_prompts);
  const sectorKey =
    normalizeOptionalString(input.sector_key) ??
    normalizeOptionalString(input.project.sector_key) ??
    normalizeOptionalString(input.project.category) ??
    input.project.target_type;
  const geoName =
    normalizeOptionalString(input.geo_name) ??
    normalizeOptionalString(input.project.primary_location) ??
    normalizeOptionalString(input.project.country) ??
    "Global";
  const geoScope =
    normalizeOptionalString(input.geo_scope) ??
    (normalizeOptionalString(input.project.primary_location) ? "city" : "country");
  const languageCode = normalizeOptionalString(input.language_code) ?? "en";
  const targetDomain = extractDomain(input.project.website_url);

  return {
    project: input.project,
    competitors: [...input.competitors],
    services:
      services.length || !normalizeOptionalString(input.project.category)
        ? services
        : [normalizeRequiredString(input.project.category, "project.category")],
    personas,
    existingPrompts,
    promptBuckets: normalizePromptBuckets(input.prompt_buckets),
    sectorKey,
    geoScope,
    geoName,
    languageCode,
    analysisRunId: normalizeOptionalString(input.analysis_run_id),
    sourcePromptSetId: normalizeOptionalString(input.source_prompt_set_id),
    sourcePromptSetVersion: input.source_prompt_set_version ?? null,
    generationReason: normalizeOptionalString(input.generation_reason),
    numberOfPrompts: Math.max(1, input.number_of_prompts ?? DEFAULT_NUMBER_OF_PROMPTS),
    model: normalizeModelName(input.model),
    targetBrandName: normalizeRequiredString(input.project.name, "project.name"),
    targetDomain,
  } satisfies ResolvedGenerationInput;
}

function buildGenerationPrompt(
  template: string,
  input: ResolvedGenerationInput,
) {
  return fillTemplate(template, {
    sector_key: input.sectorKey,
    target_type: input.project.target_type,
    geo_name: input.geoName,
    geo_scope: input.geoScope,
    language_code: input.languageCode,
    service_list: formatTemplateList(input.services),
    persona_list: formatTemplateList(input.personas),
    bucket_list: formatTemplateList(input.promptBuckets),
    existing_prompt_list: formatTemplateList(
      input.existingPrompts.map((prompt) => prompt.prompt_text),
    ),
    target_brand_name: input.targetBrandName,
    target_domain: formatTemplateValue(input.targetDomain),
    competitor_names: formatTemplateList(
      input.competitors.map((competitor) => competitor.name),
    ),
    number_of_prompts: String(input.numberOfPrompts),
  });
}

function buildGenerationJobInputContext(input: ResolvedGenerationInput) {
  return {
    project_id: input.project.id,
    project_name: input.project.name,
    sector_key: input.sectorKey,
    target_type: input.project.target_type,
    geo_scope: input.geoScope,
    geo_name: input.geoName,
    language_code: input.languageCode,
    services: [...input.services],
    personas: [...input.personas],
    prompt_buckets: [...input.promptBuckets],
    existing_prompts: input.existingPrompts.map((prompt) => ({
      id: prompt.id ?? null,
      prompt_text: prompt.prompt_text,
    })),
    target_brand_name: input.targetBrandName,
    target_domain: input.targetDomain,
    competitor_names: input.competitors.map((competitor) => competitor.name),
    number_of_prompts: input.numberOfPrompts,
    source_prompt_set_version: input.sourcePromptSetVersion,
    generation_reason: input.generationReason,
  } satisfies JsonObject;
}

function buildValidationContext(
  input: ResolvedGenerationInput,
): PromptCandidateValidationContext {
  return {
    project: {
      name: input.project.name,
      aliases: [...input.project.aliases],
      website_url: input.project.website_url,
    },
    competitors: input.competitors.map((competitor) => ({
      name: competitor.name,
      aliases: [...competitor.aliases],
      website_url: competitor.website_url,
    })),
  };
}

function normalizeRawPromptResponse(
  value: unknown,
): RawExploratoryPromptResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Generated exploratory prompt response must be an object.");
  }

  const response = value as Record<string, unknown>;

  if (!Array.isArray(response.prompts)) {
    throw new Error("Generated exploratory prompt response.prompts must be an array.");
  }

  return {
    prompts: response.prompts.map((item, index) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error(`Generated exploratory prompt response.prompts[${index}] must be an object.`);
      }

      const prompt = item as Record<string, unknown>;
      const commercialRelevance = Number(prompt.commercial_relevance);

      if (!Number.isFinite(commercialRelevance)) {
        throw new Error(
          `Generated exploratory prompt response.prompts[${index}].commercial_relevance must be a finite number.`,
        );
      }

      return {
        prompt_text: normalizeRequiredString(
          prompt.prompt_text,
          `Generated exploratory prompt response.prompts[${index}].prompt_text`,
        ),
        prompt_bucket: readRequiredLiteral(
          prompt.prompt_bucket,
          PROMPT_BUCKETS,
          `Generated exploratory prompt response.prompts[${index}].prompt_bucket`,
        ) as PromptBucket,
        persona_key: normalizeRequiredString(
          prompt.persona_key,
          `Generated exploratory prompt response.prompts[${index}].persona_key`,
        ),
        intent_stage: normalizeRequiredString(
          prompt.intent_stage,
          `Generated exploratory prompt response.prompts[${index}].intent_stage`,
        ),
        geo_scope: normalizeRequiredString(
          prompt.geo_scope,
          `Generated exploratory prompt response.prompts[${index}].geo_scope`,
        ),
        geo_name: normalizeRequiredString(
          prompt.geo_name,
          `Generated exploratory prompt response.prompts[${index}].geo_name`,
        ),
        language_code: normalizeRequiredString(
          prompt.language_code,
          `Generated exploratory prompt response.prompts[${index}].language_code`,
        ),
        commercial_relevance: commercialRelevance,
        expected_signal_type: normalizeRequiredString(
          prompt.expected_signal_type,
          `Generated exploratory prompt response.prompts[${index}].expected_signal_type`,
        ) as RawExploratoryPromptOutput["expected_signal_type"],
        why_this_prompt_is_useful: normalizeRequiredString(
          prompt.why_this_prompt_is_useful,
          `Generated exploratory prompt response.prompts[${index}].why_this_prompt_is_useful`,
        ),
      } satisfies RawExploratoryPromptOutput;
    }),
  };
}

function createCandidateInput(
  prompt: RawExploratoryPromptOutput,
  input: ResolvedGenerationInput,
) {
  const candidateText = normalizeRequiredString(prompt.prompt_text, "prompt_text");
  const sourcePromptIds = input.existingPrompts
    .map((existingPrompt) => normalizeOptionalString(existingPrompt.id))
    .filter((id): id is string => Boolean(id));
  const targetTerms = Array.from(
    new Set([input.project.name, ...input.project.aliases]),
  );
  const competitorTerms = Array.from(
    new Set(
      input.competitors.flatMap((competitor) => [
        competitor.name,
        ...competitor.aliases,
      ]),
    ),
  );

  return {
    prompt_set_key: "exploratory" as const,
    prompt_set_version: EXPLORATORY_PROMPT_SET_VERSION,
    prompt_role: "exploratory" as const,
    prompt_bucket: prompt.prompt_bucket,
    candidate_text: candidateText,
    source_type: EXPLORATORY_PROMPT_SOURCE_TYPE,
    metadata: {
      generator_version: EXPLORATORY_PROMPT_GENERATOR_VERSION,
      generation_reason:
        input.generationReason ??
        normalizeOptionalString(prompt.why_this_prompt_is_useful),
      seed_prompt_set_version: input.sourcePromptSetVersion,
      source_prompt_ids: sourcePromptIds,
      targeting: {
        sector_key: input.sectorKey,
        target_type: input.project.target_type,
        geo_scope: normalizeOptionalString(prompt.geo_scope) ?? input.geoScope,
        geo_name: normalizeOptionalString(prompt.geo_name) ?? input.geoName,
        language_code:
          normalizeOptionalString(prompt.language_code) ?? input.languageCode,
        persona_key: normalizeOptionalString(prompt.persona_key),
        intent_stage: normalizeOptionalString(prompt.intent_stage),
      },
      leakage_signals: {
        has_target_name_leakage: hasAnyMatchingTerm(candidateText, targetTerms),
        has_competitor_name_leakage: hasAnyMatchingTerm(
          candidateText,
          competitorTerms,
        ),
        potential_target_terms: targetTerms,
        potential_competitor_terms: competitorTerms,
      },
      notes: buildPromptCandidateNotes(prompt),
    },
  };
}

async function insertGenerationJob(
  client: ExploratoryPromptGeneratorClient,
  input: ResolvedGenerationInput,
) {
  const row = await readSingleRow(
    client
      .from("prompt_generation_jobs")
      .insert({
        project_id: input.project.id,
        analysis_run_id: input.analysisRunId,
        source_prompt_set_id: input.sourcePromptSetId,
        job_type: "exploratory_generation",
        status: "running",
        sector_key: input.sectorKey,
        target_type: input.project.target_type,
        geo_scope: input.geoScope,
        geo_name: input.geoName,
        language_code: input.languageCode,
        generator_version: EXPLORATORY_PROMPT_GENERATOR_VERSION,
        model_provider: OPENAI_PROVIDER,
        model_name: input.model,
        input_context: buildGenerationJobInputContext(input),
        raw_response: null,
        output_summary: {},
        validation_errors: [],
        error_message: null,
      })
      .select("*")
      .single(),
    "We could not create the exploratory prompt generation job.",
  );

  return parsePromptGenerationJobRow(row);
}

async function updateGenerationJob(
  client: ExploratoryPromptGeneratorClient,
  jobId: string,
  payload: Record<string, unknown>,
) {
  const row = await readSingleRow(
    client
      .from("prompt_generation_jobs")
      .update(payload)
      .eq("id", jobId)
      .select("*")
      .single(),
    `We could not update prompt generation job ${jobId}.`,
  );

  return parsePromptGenerationJobRow(row);
}

function isDuplicatePromptCandidateInsertError(message: string | undefined) {
  const normalized = normalizeComparableText(message);

  return (
    normalized.includes("prompt candidates candidate hash idx") ||
    normalized.includes("prompt_candidates_candidate_hash_idx") ||
    normalized.includes("duplicate key value violates unique constraint")
  );
}

async function persistValidatedCandidate(
  client: PromptCandidateStorageClient,
  candidate: PreparedPromptCandidateInput,
  validationErrors: string[],
) {
  const payload = {
    ...candidate,
    validation_status: validationErrors.length ? "invalid" : "valid",
    validation_errors: validationErrors,
  };
  const { data, error } = await client
    .from("prompt_candidates")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    if (
      validationErrors.some((message) =>
        message.startsWith("duplicate_candidate_hash:"),
      ) &&
      isDuplicatePromptCandidateInsertError(error.message)
    ) {
      return null;
    }

    throw new Error(
      formatSupabaseError(
        `We could not store prompt candidate ${candidate.candidate_hash}.`,
        error,
      ),
    );
  }

  return parsePromptCandidateRecordRow(data);
}

async function generateAndPersistCandidate(
  client: ExploratoryPromptGeneratorClient,
  validator: ReturnType<typeof createPromptCandidateValidator>,
  rawPrompt: RawExploratoryPromptOutput,
  input: ResolvedGenerationInput,
  validationContext: PromptCandidateValidationContext,
  generationJobId: string,
): Promise<CandidatePersistenceResult> {
  const result = await validator.validateGeneratedCandidate(
    createCandidateInput(rawPrompt, input),
    validationContext,
    {
      generation_job_id: generationJobId,
    },
  );
  const storedCandidate = await persistValidatedCandidate(
    client,
    result.candidate,
    result.validation_errors,
  );

  return {
    candidate: storedCandidate,
    skipped_candidate_hash: storedCandidate ? null : result.candidate.candidate_hash,
    validation_errors: [...result.validation_errors],
    is_valid: result.is_valid,
  };
}

function buildCompletedJobSummary({
  input,
  rawPromptCount,
  persistenceResults,
}: {
  input: ResolvedGenerationInput;
  rawPromptCount: number;
  persistenceResults: CandidatePersistenceResult[];
}) {
  return {
    generator_version: EXPLORATORY_PROMPT_GENERATOR_VERSION,
    prompt_set_version: EXPLORATORY_PROMPT_SET_VERSION,
    requested_prompt_count: input.numberOfPrompts,
    returned_prompt_count: rawPromptCount,
    attempted_candidate_count: persistenceResults.length,
    stored_candidate_count: persistenceResults.filter((result) => result.candidate).length,
    valid_candidate_count: persistenceResults.filter((result) => result.is_valid).length,
    invalid_candidate_count: persistenceResults.filter((result) => !result.is_valid).length,
    skipped_candidate_hashes: persistenceResults
      .map((result) => result.skipped_candidate_hash)
      .filter((candidateHash): candidateHash is string => Boolean(candidateHash)),
  } satisfies JsonObject;
}

function buildCandidateValidationErrorSummary(
  persistenceResults: CandidatePersistenceResult[],
) {
  return Array.from(
    new Set(
      persistenceResults.flatMap((result) => result.validation_errors),
    ),
  );
}

function buildFailureSummary(input: ResolvedGenerationInput) {
  return {
    generator_version: EXPLORATORY_PROMPT_GENERATOR_VERSION,
    prompt_set_version: EXPLORATORY_PROMPT_SET_VERSION,
    requested_prompt_count: input.numberOfPrompts,
    returned_prompt_count: 0,
    attempted_candidate_count: 0,
    stored_candidate_count: 0,
    valid_candidate_count: 0,
    invalid_candidate_count: 0,
    skipped_candidate_hashes: [],
  } satisfies JsonObject;
}

export function createExploratoryPromptGenerator(
  client: ExploratoryPromptGeneratorClient,
  dependencies: Partial<ExploratoryPromptGeneratorDependencies> = {},
) {
  const validator = createPromptCandidateValidator(client);
  const loadTemplate = dependencies.loadTemplate ?? defaultLoadTemplate;
  const now = dependencies.now ?? (() => new Date().toISOString());

  async function generateCandidates(
    value: GenerateExploratoryPromptCandidatesInput,
  ): Promise<GenerateExploratoryPromptCandidatesResult> {
    const requestStructured =
      dependencies.requestStructuredResponse ??
      (await import("./openai-client.ts")).requestStructuredResponse;
    const input = resolveGenerationInput(value);
    const template = loadTemplate();
    const promptText = buildGenerationPrompt(template, input);
    const validationContext = buildValidationContext(input);
    const job = await insertGenerationJob(client, input);

    try {
      const { rawOutputText, parsedOutput } =
        await requestStructured<RawExploratoryPromptResponse>({
          model: input.model,
          systemPrompt: promptText,
          userPrompt:
            "Generate exploratory prompt candidates exactly as requested and return only JSON that matches the schema.",
          schemaName: "exploratory_prompt_candidates",
          schema: GENERATED_PROMPT_SCHEMA,
        });
      const normalizedOutput = normalizeRawPromptResponse(parsedOutput);
      const persistenceResults: CandidatePersistenceResult[] = [];

      for (const rawPrompt of normalizedOutput.prompts) {
        persistenceResults.push(
          await generateAndPersistCandidate(
            client,
            validator,
            rawPrompt,
            input,
            validationContext,
            job.id,
          ),
        );
      }

      const candidates = persistenceResults
        .map((result) => result.candidate)
        .filter((candidate): candidate is PromptCandidate => Boolean(candidate));
      const skippedCandidateHashes = persistenceResults
        .map((result) => result.skipped_candidate_hash)
        .filter((candidateHash): candidateHash is string => Boolean(candidateHash));
      const completedJob = await updateGenerationJob(client, job.id, {
        status: "completed",
        raw_response: {
          raw_output_text: rawOutputText,
          parsed_output: normalizedOutput,
        },
        output_summary: buildCompletedJobSummary({
          input,
          rawPromptCount: normalizedOutput.prompts.length,
          persistenceResults,
        }),
        validation_errors: buildCandidateValidationErrorSummary(persistenceResults),
        error_message: null,
        completed_at: now(),
      });

      return {
        job: completedJob,
        candidates,
        raw_output_text: rawOutputText,
        skipped_candidate_hashes: skippedCandidateHashes,
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Exploratory prompt generation failed.";

      await updateGenerationJob(client, job.id, {
        status: "failed",
        output_summary: buildFailureSummary(input),
        validation_errors: [message],
        error_message: message,
        completed_at: now(),
      });

      throw error;
    }
  }

  return {
    generateCandidates,
  };
}
