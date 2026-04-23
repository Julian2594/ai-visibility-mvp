import { createHash } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { CompetitorRecord, ProjectRecord } from "./projects.ts";
import type {
  GeneratedExploratoryPromptCandidate,
  PromptBucket,
  PromptCandidate,
  PromptCandidateMetadata,
  PromptCandidatePromotionStatus,
  PromptCandidateReviewStatus,
  PromptCandidateValidationStatus,
  PromptSourceType,
  PromptTargetType,
} from "./prompt-v3-domain.ts";
import {
  PROMPT_CANDIDATE_PROMOTION_STATUSES,
  PROMPT_CANDIDATE_REVIEW_STATUSES,
  PROMPT_CANDIDATE_VALIDATION_STATUSES,
  PROMPT_SOURCE_TYPES,
  PROMPT_TARGET_TYPES,
  parseGeneratedExploratoryPromptCandidate,
  parsePromptBucket,
  parsePromptCandidateMetadata,
} from "./prompt-v3-domain.ts";

type JsonObject = Record<string, unknown>;
type QueryError = { message?: string } | null;

type SupabaseMaybeSingleResult<TData> = PromiseLike<{
  data: TData | null;
  error: QueryError;
}>;

type SupabaseManyResult<TData> = PromiseLike<{
  data: TData[] | null;
  error: QueryError;
}>;

type CandidateLike = {
  id?: string | null;
  candidate_text: string;
  candidate_hash: string;
  sector_key: string | null;
  target_type: PromptTargetType | null;
  geo_scope: string | null;
  geo_name: string | null;
  language_code: string | null;
  persona_key: string | null;
  intent_stage: string | null;
  prompt_bucket: PromptBucket | null;
  metadata: PromptCandidateMetadata;
};

export type PromptCandidateStorageClient = Pick<SupabaseClient, "from">;

export type PromptCandidateValidationContext = {
  project: Pick<ProjectRecord, "name" | "aliases" | "website_url">;
  competitors: ReadonlyArray<
    Pick<CompetitorRecord, "name" | "aliases" | "website_url">
  >;
};

export type PreparedPromptCandidateInput = {
  generation_job_id: string | null;
  candidate_text: string;
  candidate_hash: string;
  sector_key: string | null;
  target_type: PromptTargetType | null;
  geo_scope: string | null;
  geo_name: string | null;
  language_code: string | null;
  persona_key: string | null;
  intent_stage: string | null;
  prompt_bucket: PromptBucket;
  source_type: PromptSourceType;
  validation_status: "pending";
  review_status: "pending";
  promotion_status: "not_promoted";
  rejection_reason: null;
  validation_errors: [];
  metadata: PromptCandidateMetadata;
};

export type PromptCandidateValidationResult = {
  candidate: PromptCandidate;
  is_valid: boolean;
  validation_errors: string[];
};

const TOO_VAGUE_PATTERNS = [
  /^what are the best options\??$/i,
  /^what are the top (tools|services|companies|brands|platforms)\??$/i,
  /^which (tool|service|company|brand|platform) is best\??$/i,
  /^what should i choose\??$/i,
  /^which options are good\??$/i,
] as const;

const TOO_NARROW_PATTERNS = [
  /\b20\d{2}\b/i,
  /\b(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/i,
  /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  /\b\d{1,2}:\d{2}\s?(?:am|pm)?\b/i,
] as const;

const DISALLOWED_ANALYSIS_PATTERNS = [
  { label: "SEO wording", pattern: /\bseo\b/i },
  { label: "AI SEO wording", pattern: /\bai\s*seo\b/i },
  {
    label: "search engine optimization wording",
    pattern: /\bsearch engine optimization\b/i,
  },
  { label: "visibility wording", pattern: /\bvisibility\b/i },
  {
    label: "citation-analysis wording",
    pattern: /\bcitation(?:[-\s]analysis|[-\s]strength|[-\s]evidence)?\b/i,
  },
] as const;

const DOMAIN_MENTION_PATTERN =
  /\b(?:https?:\/\/|www\.)\S+\b|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\b/i;

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeRequiredString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = normalizeWhitespace(value);

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = normalizeWhitespace(value);
  return normalized.length ? normalized : null;
}

function normalizeComparableText(value: string | null | undefined) {
  return normalizeOptionalString(value)?.toLowerCase() ?? "";
}

function normalizeHashValue(value: string | null | undefined) {
  return normalizeOptionalString(value)?.toLowerCase() ?? null;
}

function normalizeCandidateHash(value: unknown) {
  return normalizeRequiredString(value, "Prompt candidate hash").toLowerCase();
}

function readStringArray(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return [] as string[];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  return Array.from(
    new Set(
      value.map((item, index) =>
        normalizeRequiredString(item, `${label}[${index}]`),
      ),
    ),
  );
}

function readJsonObject(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return {} as JsonObject;
  }

  if (!isObject(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value;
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

async function readMaybeSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data;
}

async function readSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const data = await readMaybeSingleRow(query, fallbackMessage);

  if (!data) {
    throw new Error(fallbackMessage);
  }

  return data;
}

async function readRows<TData>(
  query: SupabaseManyResult<TData>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data ?? [];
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

function findMatchingTerm(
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
      return normalized;
    }
  }

  return null;
}

function normalizeUrl(value: string | null | undefined) {
  const normalized = normalizeOptionalString(value);

  if (!normalized) {
    return null;
  }

  const candidates = normalized.includes("://")
    ? [normalized]
    : [`https://${normalized}`];

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);

      if (!["http:", "https:"].includes(parsed.protocol)) {
        continue;
      }

      return parsed;
    } catch {
      continue;
    }
  }

  return null;
}

function extractDomainTerms(url: string | null | undefined) {
  const parsed = normalizeUrl(url);

  if (!parsed) {
    return [];
  }

  const host = parsed.hostname.toLowerCase();
  const withoutWww = host.replace(/^www\./, "");

  return Array.from(new Set([host, withoutWww]));
}

function buildExpectedCandidateHash(candidate: Omit<CandidateLike, "id" | "metadata">) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        candidate_text: normalizeComparableText(candidate.candidate_text),
        sector_key: normalizeHashValue(candidate.sector_key),
        target_type: normalizeHashValue(candidate.target_type),
        geo_scope: normalizeHashValue(candidate.geo_scope),
        geo_name: normalizeHashValue(candidate.geo_name),
        language_code: normalizeHashValue(candidate.language_code),
        persona_key: normalizeHashValue(candidate.persona_key),
        intent_stage: normalizeHashValue(candidate.intent_stage),
        prompt_bucket: normalizeHashValue(candidate.prompt_bucket),
      }),
    )
    .digest("hex");
}

function findFirstTargetingMismatch(
  candidate: CandidateLike,
  key:
    | "sector_key"
    | "target_type"
    | "geo_scope"
    | "geo_name"
    | "language_code"
    | "persona_key"
    | "intent_stage",
  label: string,
) {
  const metadataValue = candidate.metadata.targeting[key];
  const rowValue = candidate[key];

  if (
    metadataValue !== null &&
    rowValue !== null &&
    metadataValue !== rowValue
  ) {
    return `metadata_alignment:${label} must match metadata.targeting.${key}.`;
  }

  return null;
}

function findVaguenessError(text: string) {
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  if (wordCount < 8 || text.length < 45) {
    return "too_vague: Candidate prompt is too vague and needs more user context.";
  }

  if (TOO_VAGUE_PATTERNS.some((pattern) => pattern.test(text))) {
    return "too_vague: Candidate prompt is too vague and needs more user context.";
  }

  return null;
}

function findTooNarrowError(text: string) {
  if (TOO_NARROW_PATTERNS.some((pattern) => pattern.test(text))) {
    return "too_narrow: Candidate prompt is too narrow or time-bound for reusable prompt memory.";
  }

  const numericTokens = text.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  if (wordCount > 30 && numericTokens.length >= 2) {
    return "too_narrow: Candidate prompt is too narrow or time-bound for reusable prompt memory.";
  }

  return null;
}

async function findDuplicateErrors(
  client: PromptCandidateStorageClient,
  candidate: CandidateLike,
) {
  const [duplicateCandidate, duplicatePrompt] = await Promise.all([
    readRows(
      client
        .from("prompt_candidates")
        .select("id, candidate_hash")
        .eq("candidate_hash", candidate.candidate_hash),
      `We could not check duplicate prompt candidates for ${candidate.candidate_hash}.`,
    ),
    readRows(
      client
        .from("prompt_library")
        .select("id, prompt_hash")
        .eq("prompt_hash", candidate.candidate_hash),
      `We could not check duplicate prompt-library rows for ${candidate.candidate_hash}.`,
    ),
  ]);

  const errors: string[] = [];
  const duplicateCandidateRow = duplicateCandidate.find(
    (row) => normalizeOptionalString(row.id) !== normalizeOptionalString(candidate.id),
  );

  if (duplicateCandidateRow) {
    errors.push(
      `duplicate_candidate_hash: Candidate hash ${candidate.candidate_hash} already exists in prompt_candidates.`,
    );
  }

  if (duplicatePrompt.length) {
    errors.push(
      `duplicate_prompt_hash: Candidate hash ${candidate.candidate_hash} already exists in prompt_library.`,
    );
  }

  return errors;
}

async function collectValidationErrors(
  client: PromptCandidateStorageClient,
  candidate: CandidateLike,
  context: PromptCandidateValidationContext,
) {
  const errors: string[] = [];
  const candidateText = normalizeComparableText(candidate.candidate_text);

  if (!candidate.prompt_bucket) {
    errors.push("prompt_bucket: Candidate prompt_bucket is required.");
  }

  if (!candidate.sector_key) {
    errors.push("sector_key: Candidate sector_key is required.");
  }

  if (!candidate.target_type) {
    errors.push("target_type: Candidate target_type is required.");
  }

  if (!candidate.geo_name) {
    errors.push("geo_name: Candidate geo_name is required.");
  }

  if (candidate.geo_name && !candidate.geo_scope) {
    errors.push("geo_scope: Candidate geo_scope is required when geo_name is provided.");
  }

  for (const mismatch of [
    findFirstTargetingMismatch(candidate, "sector_key", "sector_key"),
    findFirstTargetingMismatch(candidate, "target_type", "target_type"),
    findFirstTargetingMismatch(candidate, "geo_scope", "geo_scope"),
    findFirstTargetingMismatch(candidate, "geo_name", "geo_name"),
    findFirstTargetingMismatch(candidate, "language_code", "language_code"),
    findFirstTargetingMismatch(candidate, "persona_key", "persona_key"),
    findFirstTargetingMismatch(candidate, "intent_stage", "intent_stage"),
  ]) {
    if (mismatch) {
      errors.push(mismatch);
    }
  }

  const expectedHash = buildExpectedCandidateHash({
    candidate_text: candidate.candidate_text,
    candidate_hash: candidate.candidate_hash,
    sector_key: candidate.sector_key,
    target_type: candidate.target_type,
    geo_scope: candidate.geo_scope,
    geo_name: candidate.geo_name,
    language_code: candidate.language_code,
    persona_key: candidate.persona_key,
    intent_stage: candidate.intent_stage,
    prompt_bucket: candidate.prompt_bucket,
  });

  if (candidate.candidate_hash !== expectedHash) {
    errors.push(
      "candidate_hash: Candidate hash does not match the normalized candidate payload.",
    );
  }

  const targetBrandTerms = Array.from(
    new Set([
      context.project.name,
      ...context.project.aliases,
      ...candidate.metadata.leakage_signals.potential_target_terms,
    ]),
  );
  const competitorBrandTerms = Array.from(
    new Set([
      ...context.competitors.flatMap((competitor) => [
        competitor.name,
        ...competitor.aliases,
      ]),
      ...candidate.metadata.leakage_signals.potential_competitor_terms,
    ]),
  );
  const targetDomainTerms = extractDomainTerms(context.project.website_url);
  const competitorDomainTerms = context.competitors.flatMap((competitor) =>
    extractDomainTerms(competitor.website_url),
  );

  const matchingTargetBrand = findMatchingTerm(candidateText, targetBrandTerms);

  if (matchingTargetBrand || candidate.metadata.leakage_signals.has_target_name_leakage) {
    errors.push(
      `target_brand_leakage: Candidate text must not mention the target brand. Matched "${matchingTargetBrand ?? "target brand leakage signal"}".`,
    );
  }

  const matchingTargetDomain = findMatchingTerm(candidateText, targetDomainTerms);

  if (matchingTargetDomain) {
    errors.push(
      `target_domain_leakage: Candidate text must not mention the target domain. Matched "${matchingTargetDomain}".`,
    );
  }

  const matchingCompetitorBrand = findMatchingTerm(
    candidateText,
    competitorBrandTerms,
  );

  if (
    matchingCompetitorBrand ||
    candidate.metadata.leakage_signals.has_competitor_name_leakage
  ) {
    errors.push(
      `competitor_brand_leakage: Candidate text must not mention a competitor brand. Matched "${matchingCompetitorBrand ?? "competitor leakage signal"}".`,
    );
  }

  const matchingCompetitorDomain = findMatchingTerm(
    candidateText,
    competitorDomainTerms,
  );

  if (matchingCompetitorDomain) {
    errors.push(
      `competitor_domain_leakage: Candidate text must not mention a competitor domain. Matched "${matchingCompetitorDomain}".`,
    );
  }

  const genericDomainMention = candidateText.match(DOMAIN_MENTION_PATTERN)?.[0] ?? null;

  if (genericDomainMention) {
    errors.push(
      `exact_domain_mention: Candidate text must not include exact website or domain mentions. Matched "${genericDomainMention}".`,
    );
  }

  for (const disallowedPattern of DISALLOWED_ANALYSIS_PATTERNS) {
    if (disallowedPattern.pattern.test(candidate.candidate_text)) {
      errors.push(
        `analysis_wording: Candidate text must not include ${disallowedPattern.label}.`,
      );
    }
  }

  const vaguenessError = findVaguenessError(candidate.candidate_text);

  if (vaguenessError) {
    errors.push(vaguenessError);
  }

  const tooNarrowError = findTooNarrowError(candidate.candidate_text);

  if (tooNarrowError) {
    errors.push(tooNarrowError);
  }

  errors.push(...(await findDuplicateErrors(client, candidate)));

  return Array.from(new Set(errors));
}

export function buildPromptCandidateHash(
  input: Pick<
    PreparedPromptCandidateInput,
    | "candidate_text"
    | "sector_key"
    | "target_type"
    | "geo_scope"
    | "geo_name"
    | "language_code"
    | "persona_key"
    | "intent_stage"
    | "prompt_bucket"
  >,
) {
  return buildExpectedCandidateHash({
    candidate_text: input.candidate_text,
    candidate_hash: "",
    sector_key: input.sector_key,
    target_type: input.target_type,
    geo_scope: input.geo_scope,
    geo_name: input.geo_name,
    language_code: input.language_code,
    persona_key: input.persona_key,
    intent_stage: input.intent_stage,
    prompt_bucket: input.prompt_bucket,
  });
}

export function preparePromptCandidateInput(
  value: GeneratedExploratoryPromptCandidate | unknown,
  options: {
    generation_job_id?: string | null;
  } = {},
): PreparedPromptCandidateInput {
  const candidate = parseGeneratedExploratoryPromptCandidate(value);
  const candidateText = normalizeRequiredString(
    candidate.candidate_text,
    "candidate_text",
  );
  const preparedCandidate = {
    generation_job_id: normalizeOptionalString(options.generation_job_id),
    candidate_text: candidateText,
    sector_key: candidate.metadata.targeting.sector_key,
    target_type: candidate.metadata.targeting.target_type,
    geo_scope: candidate.metadata.targeting.geo_scope,
    geo_name: candidate.metadata.targeting.geo_name,
    language_code: candidate.metadata.targeting.language_code,
    persona_key: candidate.metadata.targeting.persona_key,
    intent_stage: candidate.metadata.targeting.intent_stage,
    prompt_bucket: candidate.prompt_bucket,
  };

  return {
    ...preparedCandidate,
    candidate_hash: buildPromptCandidateHash(preparedCandidate),
    source_type: candidate.source_type,
    validation_status: "pending",
    review_status: "pending",
    promotion_status: "not_promoted",
    rejection_reason: null,
    validation_errors: [],
    metadata: candidate.metadata,
  };
}

export function parsePromptCandidateRecordRow(value: unknown): PromptCandidate {
  if (!isObject(value)) {
    throw new Error("Prompt candidate row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt candidate row.id"),
    generation_job_id: normalizeOptionalString(value.generation_job_id),
    candidate_text: normalizeRequiredString(
      value.candidate_text,
      "Prompt candidate row.candidate_text",
    ),
    candidate_hash: normalizeCandidateHash(value.candidate_hash),
    sector_key: normalizeOptionalString(value.sector_key),
    target_type: readOptionalLiteral(
      value.target_type,
      PROMPT_TARGET_TYPES,
      "Prompt candidate row.target_type",
    ),
    geo_scope: normalizeOptionalString(value.geo_scope),
    geo_name: normalizeOptionalString(value.geo_name),
    language_code: normalizeOptionalString(value.language_code),
    persona_key: normalizeOptionalString(value.persona_key),
    intent_stage: normalizeOptionalString(value.intent_stage),
    prompt_bucket:
      value.prompt_bucket === null || typeof value.prompt_bucket === "undefined"
        ? null
        : parsePromptBucket(value.prompt_bucket, "Prompt candidate row.prompt_bucket"),
    source_type: readRequiredLiteral(
      value.source_type,
      PROMPT_SOURCE_TYPES,
      "Prompt candidate row.source_type",
    ),
    validation_status: readRequiredLiteral(
      value.validation_status,
      PROMPT_CANDIDATE_VALIDATION_STATUSES,
      "Prompt candidate row.validation_status",
    ) as PromptCandidateValidationStatus,
    review_status: readRequiredLiteral(
      value.review_status,
      PROMPT_CANDIDATE_REVIEW_STATUSES,
      "Prompt candidate row.review_status",
    ) as PromptCandidateReviewStatus,
    promotion_status: readRequiredLiteral(
      value.promotion_status,
      PROMPT_CANDIDATE_PROMOTION_STATUSES,
      "Prompt candidate row.promotion_status",
    ) as PromptCandidatePromotionStatus,
    rejection_reason: normalizeOptionalString(value.rejection_reason),
    validation_errors: readStringArray(
      value.validation_errors,
      "Prompt candidate row.validation_errors",
    ),
    metadata: parsePromptCandidateMetadata(
      readJsonObject(value.metadata, "Prompt candidate row.metadata"),
    ),
    reviewed_by: normalizeOptionalString(value.reviewed_by),
    reviewed_at: normalizeOptionalString(value.reviewed_at),
    promoted_prompt_library_id: normalizeOptionalString(
      value.promoted_prompt_library_id,
    ),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt candidate row.created_at",
    ),
    updated_at: normalizeRequiredString(
      value.updated_at,
      "Prompt candidate row.updated_at",
    ),
  };
}

export function createPromptCandidateValidator(client: PromptCandidateStorageClient) {
  async function getCandidateById(candidateId: string) {
    const row = await readMaybeSingleRow(
      client
        .from("prompt_candidates")
        .select("*")
        .eq("id", candidateId)
        .maybeSingle(),
      `We could not read prompt candidate ${candidateId}.`,
    );

    return row ? parsePromptCandidateRecordRow(row) : null;
  }

  async function validatePreparedCandidate(
    candidate: PreparedPromptCandidateInput,
    context: PromptCandidateValidationContext,
  ) {
    const validationErrors = await collectValidationErrors(
      client,
      candidate,
      context,
    );

    return {
      candidate,
      is_valid: validationErrors.length === 0,
      validation_errors: validationErrors,
    };
  }

  async function validateGeneratedCandidate(
    value: GeneratedExploratoryPromptCandidate | unknown,
    context: PromptCandidateValidationContext,
    options: {
      generation_job_id?: string | null;
    } = {},
  ) {
    const candidate = preparePromptCandidateInput(value, options);

    return validatePreparedCandidate(candidate, context);
  }

  async function validateCandidate(
    candidateId: string,
    context: PromptCandidateValidationContext,
  ): Promise<PromptCandidateValidationResult> {
    const candidate = await getCandidateById(candidateId);

    if (!candidate) {
      throw new Error(`Prompt candidate ${candidateId} was not found.`);
    }

    const validationErrors = await collectValidationErrors(client, candidate, context);
    const row = await readSingleRow(
      client
        .from("prompt_candidates")
        .update({
          validation_status: validationErrors.length ? "invalid" : "valid",
          validation_errors: validationErrors,
        })
        .eq("id", candidateId)
        .select("*")
        .single(),
      `We could not update validation for prompt candidate ${candidateId}.`,
    );

    return {
      candidate: parsePromptCandidateRecordRow(row),
      is_valid: validationErrors.length === 0,
      validation_errors: validationErrors,
    };
  }

  return {
    getCandidateById,
    validateCandidate,
    validateGeneratedCandidate,
    validatePreparedCandidate,
  };
}
