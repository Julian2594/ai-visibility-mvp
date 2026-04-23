export const PROMPT_TARGET_TYPES = [
  "website",
  "service",
  "product",
  "brand",
] as const;

export type PromptTargetType = (typeof PROMPT_TARGET_TYPES)[number];

export const PROMPT_ROLES = [
  "core",
  "diagnostic",
  "exploratory",
] as const;

export type PromptRole = (typeof PROMPT_ROLES)[number];

export const PROMPT_SET_KEYS = [...PROMPT_ROLES] as const;

export type PromptSetKey = (typeof PROMPT_SET_KEYS)[number];
export type PromptSetVersion = `${PromptSetKey}_v${number}`;

export const PROMPT_SOURCE_TYPES = [
  "legacy_rule_file",
  "rule_file",
  "manual_seed",
  "manual_import",
  "prompt_candidate",
  "optimizer",
] as const;

export type PromptSourceType = (typeof PROMPT_SOURCE_TYPES)[number];

export const PROMPT_LIFECYCLE_STATUSES = [
  "draft",
  "approved",
  "active",
  "retired",
  "archived",
] as const;

export type PromptLifecycleStatus = (typeof PROMPT_LIFECYCLE_STATUSES)[number];

export const PROMPT_BUCKETS = [
  "best_options",
  "local_nearby",
  "trust_reviews",
  "price_value",
  "alternatives",
  "urgent_need",
  "comparison",
  "problem_solution",
] as const;

export type PromptBucket = (typeof PROMPT_BUCKETS)[number];

export const PROMPT_SET_STATUSES = [
  "draft",
  "active",
  "deprecated",
  "archived",
] as const;

export type PromptSetStatus = (typeof PROMPT_SET_STATUSES)[number];

export const PROMPT_GENERATION_JOB_TYPES = [
  "exploratory_generation",
  "optimizer_suggestion_generation",
  "candidate_validation",
  "other",
] as const;

export type PromptGenerationJobType =
  (typeof PROMPT_GENERATION_JOB_TYPES)[number];

export const PROMPT_GENERATION_JOB_STATUSES = [
  "pending",
  "running",
  "completed",
  "failed",
  "cancelled",
] as const;

export type PromptGenerationJobStatus =
  (typeof PROMPT_GENERATION_JOB_STATUSES)[number];

export const PROMPT_CANDIDATE_VALIDATION_STATUSES = [
  "pending",
  "valid",
  "invalid",
] as const;

export type PromptCandidateValidationStatus =
  (typeof PROMPT_CANDIDATE_VALIDATION_STATUSES)[number];

export const PROMPT_CANDIDATE_REVIEW_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "archived",
] as const;

export type PromptCandidateReviewStatus =
  (typeof PROMPT_CANDIDATE_REVIEW_STATUSES)[number];

export const PROMPT_CANDIDATE_PROMOTION_STATUSES = [
  "not_promoted",
  "promoted",
  "archived",
] as const;

export type PromptCandidatePromotionStatus =
  (typeof PROMPT_CANDIDATE_PROMOTION_STATUSES)[number];

export const KPI_EVALUATOR_STATUSES = [
  "draft",
  "active",
  "deprecated",
  "archived",
] as const;

export type KpiEvaluatorStatus = (typeof KPI_EVALUATOR_STATUSES)[number];

export const TARGET_SENTIMENTS = [
  "positive",
  "neutral",
  "negative",
  "mixed",
] as const;

export type TargetSentiment = (typeof TARGET_SENTIMENTS)[number];

export const RECOMMENDATION_STRENGTHS = [
  "high",
  "medium",
  "low",
  "none",
] as const;

export type RecommendationStrength =
  (typeof RECOMMENDATION_STRENGTHS)[number];

export const PROMPT_OPTIMIZER_ACTIONS = [
  "keep_active",
  "promote_to_diagnostic",
  "consider_for_next_core_version",
  "needs_more_data",
  "generate_more_exploratory_candidates",
  "archive",
] as const;

export type PromptOptimizerAction =
  (typeof PROMPT_OPTIMIZER_ACTIONS)[number];

export const CLIENT_REPORT_SECTIONS = [
  "AI Visibility Score",
  "Search Intent Breakdown",
  "Competitor Comparison",
  "Recommendation Quality",
  "Citation & Evidence Strength",
  "Growth Opportunities",
] as const;

export type ClientReportSection = (typeof CLIENT_REPORT_SECTIONS)[number];
export type ClientReportSections = typeof CLIENT_REPORT_SECTIONS;

type JsonObject = Record<string, unknown>;

export type PromptQualityMetrics = {
  quality_score: number | null;
  relevance_score: number | null;
  discrimination_score: number | null;
  stability_score: number | null;
  evidence_richness_score: number | null;
  actionability_score: number | null;
};

export type PromptLibraryRecord = PromptQualityMetrics & {
  id: string;
  prompt_text: string;
  prompt_hash: string;
  sector_key: string | null;
  target_type: PromptTargetType | null;
  geo_scope: string | null;
  geo_name: string | null;
  language_code: string | null;
  locale: string | null;
  persona_key: string | null;
  intent_stage: string | null;
  prompt_bucket: PromptBucket | null;
  source_type: PromptSourceType;
  lifecycle_status: PromptLifecycleStatus;
  is_core: boolean;
  is_active: boolean;
  rule_version: string | null;
  core_prompt_set_version: PromptSetVersion | null;
  times_used: number;
  last_used_at: string | null;
  metadata: JsonObject;
  risk_flags: string[];
  supersedes_prompt_id: string | null;
  created_at: string;
  updated_at: string;
};

export type PromptSet = {
  id: string;
  set_key: PromptSetKey;
  set_type: PromptRole;
  set_version: PromptSetVersion;
  name: string;
  description: string | null;
  status: PromptSetStatus;
  compatibility_notes: string | null;
  selection_policy: JsonObject;
  created_at: string;
  updated_at: string;
};

export type PromptSetItem = {
  id: string;
  prompt_set_id: string;
  prompt_library_id: string;
  role: PromptRole;
  prompt_bucket: PromptBucket | null;
  counts_toward_visibility_score: boolean;
  weight: number;
  sort_order: number;
  created_at: string;
};

export type PromptGenerationJob = {
  id: string;
  project_id: string | null;
  analysis_run_id: string | null;
  source_prompt_set_id: string | null;
  job_type: PromptGenerationJobType;
  status: PromptGenerationJobStatus;
  sector_key: string | null;
  target_type: PromptTargetType | null;
  geo_scope: string | null;
  geo_name: string | null;
  language_code: string | null;
  generator_version: string | null;
  model_provider: string | null;
  model_name: string | null;
  input_context: JsonObject;
  raw_response: JsonObject | null;
  output_summary: JsonObject;
  validation_errors: string[];
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

export type PromptCandidateTargeting = {
  sector_key: string | null;
  target_type: PromptTargetType | null;
  geo_scope: string | null;
  geo_name: string | null;
  language_code: string | null;
  persona_key: string | null;
  intent_stage: string | null;
};

export type PromptCandidateLeakageSignals = {
  has_target_name_leakage: boolean;
  has_competitor_name_leakage: boolean;
  potential_target_terms: string[];
  potential_competitor_terms: string[];
};

export type PromptCandidateMetadata = {
  generator_version: string | null;
  generation_reason: string | null;
  seed_prompt_set_version: PromptSetVersion | null;
  source_prompt_ids: string[];
  targeting: PromptCandidateTargeting;
  leakage_signals: PromptCandidateLeakageSignals;
  notes: string | null;
};

export type GeneratedExploratoryPromptCandidate = {
  prompt_set_key: "exploratory";
  prompt_set_version: PromptSetVersion;
  prompt_role: "exploratory";
  prompt_bucket: PromptBucket;
  candidate_text: string;
  source_type: PromptSourceType;
  metadata: PromptCandidateMetadata;
};

export type PromptCandidate = {
  id: string;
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
  prompt_bucket: PromptBucket | null;
  source_type: PromptSourceType;
  validation_status: PromptCandidateValidationStatus;
  review_status: PromptCandidateReviewStatus;
  promotion_status: PromptCandidatePromotionStatus;
  rejection_reason: string | null;
  validation_errors: string[];
  metadata: PromptCandidateMetadata;
  reviewed_by: string | null;
  reviewed_at: string | null;
  promoted_prompt_library_id: string | null;
  created_at: string;
  updated_at: string;
};

export type KpiCompetitorResult = {
  name: string;
  mentioned: boolean;
  rank_position: number | null;
};

export type KpiEvaluatorOutput = {
  schema_version: string;
  evaluator_version: string;
  target_mentioned: boolean;
  target_rank_position: number | null;
  target_sentiment: TargetSentiment | null;
  recommendation_strength: RecommendationStrength | null;
  competitor_mentions_count: number;
  competitor_results: KpiCompetitorResult[];
  owned_citation_count: number;
  third_party_citation_count: number;
  citation_count: number;
  source_urls: string[];
  evidence_richness_score: number | null;
  actionability_score: number | null;
  confidence_score: number | null;
  visibility_score: number | null;
  notes: string | null;
};

export type PromptRunResult = {
  id: string;
  project_id: string;
  analysis_run_id: string;
  analysis_item_id: string | null;
  prompt_library_id: string | null;
  prompt_candidate_id: string | null;
  prompt_set_id: string | null;
  prompt_set_item_id: string | null;
  prompt_set_key: PromptSetKey;
  prompt_set_version: PromptSetVersion;
  prompt_role: PromptRole;
  prompt_bucket: PromptBucket | null;
  prompt_origin: PromptSourceType | null;
  counts_toward_visibility_score: boolean;
  evaluator_version: string;
  kpi_schema_version: string;
  model_provider: string | null;
  model_name: string | null;
  model_params: JsonObject;
  prompt_text: string;
  raw_answer: string | null;
  raw_citations: unknown[];
  evaluator_output: JsonObject;
  target_mentioned: boolean | null;
  target_rank_position: number | null;
  target_sentiment: TargetSentiment | null;
  recommendation_strength: RecommendationStrength | null;
  competitor_mentions_count: number | null;
  competitor_results: KpiCompetitorResult[];
  owned_citation_count: number;
  third_party_citation_count: number;
  citation_count: number;
  evidence_richness_score: number | null;
  actionability_score: number | null;
  confidence_score: number | null;
  visibility_score: number | null;
  error_message: string | null;
  created_at: string;
};

export type ScoringInputValues = {
  mention_rate: number;
  average_rank_score: number;
  citation_rate: number;
};

export type PromptOptimizerRecommendation = {
  action: PromptOptimizerAction;
  confidence: number;
  reason: string;
  recommended_prompt_set_key: PromptSetKey | null;
  recommended_prompt_bucket: PromptBucket | null;
  projected_quality_score: number | null;
  notes: string | null;
};

export type PromptPerformanceRollup = PromptQualityMetrics & {
  id: string;
  prompt_library_id: string;
  prompt_set_id: string | null;
  prompt_set_version: PromptSetVersion | null;
  window_start: string;
  window_end: string;
  platform: string | null;
  evaluator_version: string | null;
  kpi_schema_version: string | null;
  times_used: number;
  mention_rate: number | null;
  recommendation_rate: number | null;
  top_3_rate: number | null;
  top_recommendation_rate: number | null;
  passing_mention_rate: number | null;
  average_target_rank: number | null;
  average_visibility_score: number | null;
  average_competitor_mentions: number | null;
  recommendation: PromptOptimizerRecommendation | null;
  created_at: string;
};

export type KpiEvaluatorVersion = {
  id: string;
  evaluator_version: string;
  evaluator_name: string;
  kpi_schema_version: string;
  output_schema: JsonObject;
  normalization_notes: string | null;
  status: KpiEvaluatorStatus;
  activated_at: string | null;
  deprecated_at: string | null;
  created_at: string;
};

const PROMPT_SET_VERSION_PATTERN =
  /^(core|diagnostic|exploratory)_v([1-9]\d*)$/;

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\s+/g, " ").trim();
}

function parseObject(value: unknown, label: string) {
  if (!isObject(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value;
}

function parseNonEmptyString(value: unknown, label: string) {
  const normalized = normalizeText(value);

  if (!normalized) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function parseOptionalString(value: unknown) {
  const normalized = normalizeText(value);
  return normalized || null;
}

function parseBoolean(value: unknown, label: string) {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }

  return value;
}

function parseNonNegativeInteger(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return Number(value);
}

function parsePositiveIntegerOrNull(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new Error(`${label} must be a positive integer or null.`);
  }

  return Number(value);
}

function parseNumberInRange(
  value: unknown,
  label: string,
  options: {
    min: number;
    max: number;
    allowNull?: false;
  },
): number;
function parseNumberInRange(
  value: unknown,
  label: string,
  options: {
    min: number;
    max: number;
    allowNull: true;
  },
): number | null;
function parseNumberInRange(
  value: unknown,
  label: string,
  {
    min,
    max,
    allowNull = false,
  }: {
    min: number;
    max: number;
    allowNull?: boolean;
  },
) {
  if (value === null || typeof value === "undefined") {
    if (allowNull) {
      return null;
    }

    throw new Error(`${label} must be a number.`);
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }

  if (value < min || value > max) {
    throw new Error(`${label} must be between ${min} and ${max}.`);
  }

  return value;
}

function parseOptionalPromptTargetType(
  value: unknown,
  label: string,
): PromptTargetType | null {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  return parseLiteral(value, label, PROMPT_TARGET_TYPES);
}

function parseStringArray(
  value: unknown,
  label: string,
  { allowEmpty = true }: { allowEmpty?: boolean } = {},
) {
  if (typeof value === "undefined") {
    return [] as string[];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  const items = Array.from(
    new Set(
      value
        .map((item, index) => parseNonEmptyString(item, `${label}[${index}]`))
        .filter(Boolean),
    ),
  );

  if (!allowEmpty && !items.length) {
    throw new Error(`${label} must include at least one string.`);
  }

  return items;
}

function parseUrlArray(value: unknown, label: string) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of URLs.`);
  }

  const urls = Array.from(
    new Set(
      value.map((item, index) => {
        const normalized = parseNonEmptyString(item, `${label}[${index}]`);

        try {
          const parsed = new URL(normalized);

          if (!["http:", "https:"].includes(parsed.protocol)) {
            throw new Error();
          }

          return parsed.toString();
        } catch {
          throw new Error(`${label}[${index}] must be a valid http(s) URL.`);
        }
      }),
    ),
  );

  return urls;
}

function parseLiteral<TValue extends string>(
  value: unknown,
  label: string,
  allowed: readonly TValue[],
) {
  const normalized = normalizeText(value);

  if (!normalized) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  if (!allowed.includes(normalized as TValue)) {
    throw new Error(
      `${label} must be one of: ${allowed.join(", ")}.`,
    );
  }

  return normalized as TValue;
}

export function validatePromptRole(value: unknown): value is PromptRole {
  return (
    typeof value === "string" &&
    PROMPT_ROLES.includes(value.trim() as PromptRole)
  );
}

export function parsePromptRole(value: unknown, label = "Prompt role") {
  return parseLiteral(value, label, PROMPT_ROLES);
}

export function validatePromptSetKey(value: unknown): value is PromptSetKey {
  return (
    typeof value === "string" &&
    PROMPT_SET_KEYS.includes(value.trim() as PromptSetKey)
  );
}

export function parsePromptSetKey(value: unknown, label = "Prompt set key") {
  return parseLiteral(value, label, PROMPT_SET_KEYS);
}

export function validatePromptSetVersion(
  value: unknown,
  expectedKey?: PromptSetKey,
): value is PromptSetVersion {
  if (typeof value !== "string") {
    return false;
  }

  const normalized = value.trim();
  const match = normalized.match(PROMPT_SET_VERSION_PATTERN);

  if (!match) {
    return false;
  }

  return !expectedKey || match[1] === expectedKey;
}

export function parsePromptSetVersion(
  value: unknown,
  expectedKey?: PromptSetKey,
  label = "Prompt set version",
) {
  if (!validatePromptSetVersion(value, expectedKey)) {
    const requirement = expectedKey
      ? ` and match ${expectedKey}_v<number>`
      : "";

    throw new Error(
      `${label} must follow <set_key>_v<number>${requirement}.`,
    );
  }

  return value.trim() as PromptSetVersion;
}

export function validatePromptBucket(value: unknown): value is PromptBucket {
  return (
    typeof value === "string" &&
    PROMPT_BUCKETS.includes(value.trim() as PromptBucket)
  );
}

export function parsePromptBucket(value: unknown, label = "Prompt bucket") {
  return parseLiteral(value, label, PROMPT_BUCKETS);
}

export function validatePromptLifecycleStatus(
  value: unknown,
): value is PromptLifecycleStatus {
  return (
    typeof value === "string" &&
    PROMPT_LIFECYCLE_STATUSES.includes(
      value.trim() as PromptLifecycleStatus,
    )
  );
}

export function validatePromptLifecycleState(
  value: unknown,
): value is PromptLifecycleStatus {
  return validatePromptLifecycleStatus(value);
}

export function parsePromptLifecycleStatus(
  value: unknown,
  label = "Prompt lifecycle status",
) {
  return parseLiteral(value, label, PROMPT_LIFECYCLE_STATUSES);
}

export function parsePromptLifecycleState(
  value: unknown,
  label = "Prompt lifecycle state",
) {
  return parsePromptLifecycleStatus(value, label);
}

export function parsePromptCandidateMetadata(
  value: unknown,
): PromptCandidateMetadata {
  const metadata = parseObject(value, "Prompt candidate metadata");
  const targeting = isObject(metadata.targeting) ? metadata.targeting : {};
  const leakageSignals = isObject(metadata.leakage_signals)
    ? metadata.leakage_signals
    : {};

  return {
    generator_version: parseOptionalString(metadata.generator_version),
    generation_reason: parseOptionalString(metadata.generation_reason),
    seed_prompt_set_version:
      metadata.seed_prompt_set_version === null ||
      typeof metadata.seed_prompt_set_version === "undefined"
        ? null
        : parsePromptSetVersion(
            metadata.seed_prompt_set_version,
            undefined,
            "Prompt candidate metadata.seed_prompt_set_version",
          ),
    source_prompt_ids: parseStringArray(
      metadata.source_prompt_ids,
      "Prompt candidate metadata.source_prompt_ids",
    ),
    targeting: {
      sector_key: parseOptionalString(targeting.sector_key),
      target_type: parseOptionalPromptTargetType(
        targeting.target_type,
        "Prompt candidate metadata.targeting.target_type",
      ),
      geo_scope: parseOptionalString(targeting.geo_scope),
      geo_name: parseOptionalString(targeting.geo_name),
      language_code: parseOptionalString(targeting.language_code),
      persona_key: parseOptionalString(targeting.persona_key),
      intent_stage: parseOptionalString(targeting.intent_stage),
    },
    leakage_signals: {
      has_target_name_leakage: parseBoolean(
        leakageSignals.has_target_name_leakage ?? false,
        "Prompt candidate metadata.leakage_signals.has_target_name_leakage",
      ),
      has_competitor_name_leakage: parseBoolean(
        leakageSignals.has_competitor_name_leakage ?? false,
        "Prompt candidate metadata.leakage_signals.has_competitor_name_leakage",
      ),
      potential_target_terms: parseStringArray(
        leakageSignals.potential_target_terms,
        "Prompt candidate metadata.leakage_signals.potential_target_terms",
      ),
      potential_competitor_terms: parseStringArray(
        leakageSignals.potential_competitor_terms,
        "Prompt candidate metadata.leakage_signals.potential_competitor_terms",
      ),
    },
    notes: parseOptionalString(metadata.notes),
  };
}

export function validatePromptCandidateMetadata(
  value: unknown,
): value is PromptCandidateMetadata {
  try {
    parsePromptCandidateMetadata(value);
    return true;
  } catch {
    return false;
  }
}

export function parseGeneratedExploratoryPromptCandidate(
  value: unknown,
): GeneratedExploratoryPromptCandidate {
  const candidate = parseObject(value, "Generated exploratory prompt candidate");
  const promptSetKey = parsePromptSetKey(
    candidate.prompt_set_key,
    "Generated exploratory prompt candidate.prompt_set_key",
  );
  const promptRole = parsePromptRole(
    candidate.prompt_role,
    "Generated exploratory prompt candidate.prompt_role",
  );

  if (promptSetKey !== "exploratory") {
    throw new Error(
      "Generated exploratory prompt candidate.prompt_set_key must be exploratory.",
    );
  }

  if (promptRole !== "exploratory") {
    throw new Error(
      "Generated exploratory prompt candidate.prompt_role must be exploratory.",
    );
  }

  return {
    prompt_set_key: promptSetKey,
    prompt_set_version: parsePromptSetVersion(
      candidate.prompt_set_version,
      promptSetKey,
      "Generated exploratory prompt candidate.prompt_set_version",
    ),
    prompt_role: promptRole,
    prompt_bucket: parsePromptBucket(
      candidate.prompt_bucket,
      "Generated exploratory prompt candidate.prompt_bucket",
    ),
    candidate_text: parseNonEmptyString(
      candidate.candidate_text,
      "Generated exploratory prompt candidate.candidate_text",
    ),
    source_type: parseLiteral(
      candidate.source_type,
      "Generated exploratory prompt candidate.source_type",
      PROMPT_SOURCE_TYPES,
    ),
    metadata: parsePromptCandidateMetadata(candidate.metadata),
  };
}

export function validateGeneratedExploratoryPromptCandidate(
  value: unknown,
): value is GeneratedExploratoryPromptCandidate {
  try {
    parseGeneratedExploratoryPromptCandidate(value);
    return true;
  } catch {
    return false;
  }
}

function parseKpiCompetitorResult(
  value: unknown,
  index: number,
): KpiCompetitorResult {
  const result = parseObject(value, `KPI evaluator output.competitor_results[${index}]`);

  return {
    name: parseNonEmptyString(
      result.name,
      `KPI evaluator output.competitor_results[${index}].name`,
    ),
    mentioned: parseBoolean(
      result.mentioned,
      `KPI evaluator output.competitor_results[${index}].mentioned`,
    ),
    rank_position: parsePositiveIntegerOrNull(
      result.rank_position,
      `KPI evaluator output.competitor_results[${index}].rank_position`,
    ),
  };
}

export function parseKpiEvaluatorOutput(value: unknown): KpiEvaluatorOutput {
  const output = parseObject(value, "KPI evaluator output");

  if (!Array.isArray(output.competitor_results)) {
    throw new Error(
      "KPI evaluator output.competitor_results must be an array.",
    );
  }

  const competitorResults = output.competitor_results.map((item, index) =>
    parseKpiCompetitorResult(item, index),
  );
  const competitorMentionsCount = parseNonNegativeInteger(
    output.competitor_mentions_count,
    "KPI evaluator output.competitor_mentions_count",
  );
  const mentionedCompetitorCount = competitorResults.filter(
    (result) => result.mentioned,
  ).length;

  if (competitorMentionsCount !== mentionedCompetitorCount) {
    throw new Error(
      "KPI evaluator output.competitor_mentions_count must match the number of mentioned competitor_results.",
    );
  }

  const targetMentioned = parseBoolean(
    output.target_mentioned,
    "KPI evaluator output.target_mentioned",
  );
  const targetRankPosition = parsePositiveIntegerOrNull(
    output.target_rank_position,
    "KPI evaluator output.target_rank_position",
  );

  if (!targetMentioned && targetRankPosition !== null) {
    throw new Error(
      "KPI evaluator output.target_rank_position must be null when target_mentioned is false.",
    );
  }

  const ownedCitationCount = parseNonNegativeInteger(
    output.owned_citation_count,
    "KPI evaluator output.owned_citation_count",
  );
  const thirdPartyCitationCount = parseNonNegativeInteger(
    output.third_party_citation_count,
    "KPI evaluator output.third_party_citation_count",
  );
  const citationCount = parseNonNegativeInteger(
    output.citation_count,
    "KPI evaluator output.citation_count",
  );

  if (citationCount < ownedCitationCount + thirdPartyCitationCount) {
    throw new Error(
      "KPI evaluator output.citation_count must be at least the sum of owned and third-party citation counts.",
    );
  }

  return {
    schema_version: parseNonEmptyString(
      output.schema_version,
      "KPI evaluator output.schema_version",
    ),
    evaluator_version: parseNonEmptyString(
      output.evaluator_version,
      "KPI evaluator output.evaluator_version",
    ),
    target_mentioned: targetMentioned,
    target_rank_position: targetRankPosition,
    target_sentiment:
      output.target_sentiment === null || typeof output.target_sentiment === "undefined"
        ? null
        : parseLiteral(
            output.target_sentiment,
            "KPI evaluator output.target_sentiment",
            TARGET_SENTIMENTS,
          ),
    recommendation_strength:
      output.recommendation_strength === null ||
      typeof output.recommendation_strength === "undefined"
        ? null
        : parseLiteral(
            output.recommendation_strength,
            "KPI evaluator output.recommendation_strength",
            RECOMMENDATION_STRENGTHS,
          ),
    competitor_mentions_count: competitorMentionsCount,
    competitor_results: competitorResults,
    owned_citation_count: ownedCitationCount,
    third_party_citation_count: thirdPartyCitationCount,
    citation_count: citationCount,
    source_urls: parseUrlArray(
      output.source_urls,
      "KPI evaluator output.source_urls",
    ),
    evidence_richness_score: parseNumberInRange(
      output.evidence_richness_score,
      "KPI evaluator output.evidence_richness_score",
      { min: 0, max: 1, allowNull: true },
    ),
    actionability_score: parseNumberInRange(
      output.actionability_score,
      "KPI evaluator output.actionability_score",
      { min: 0, max: 1, allowNull: true },
    ),
    confidence_score: parseNumberInRange(
      output.confidence_score,
      "KPI evaluator output.confidence_score",
      { min: 0, max: 1, allowNull: true },
    ),
    visibility_score: parseNumberInRange(
      output.visibility_score,
      "KPI evaluator output.visibility_score",
      { min: 0, max: 100, allowNull: true },
    ),
    notes: parseOptionalString(output.notes),
  };
}

export function validateKpiEvaluatorOutput(
  value: unknown,
): value is KpiEvaluatorOutput {
  try {
    parseKpiEvaluatorOutput(value);
    return true;
  } catch {
    return false;
  }
}

export function parseScoringInputValues(value: unknown): ScoringInputValues {
  const input = parseObject(value, "Scoring input values");

  return {
    mention_rate: parseNumberInRange(
      input.mention_rate,
      "Scoring input values.mention_rate",
      { min: 0, max: 1 },
    ),
    average_rank_score: parseNumberInRange(
      input.average_rank_score,
      "Scoring input values.average_rank_score",
      { min: 0, max: 1 },
    ),
    citation_rate: parseNumberInRange(
      input.citation_rate,
      "Scoring input values.citation_rate",
      { min: 0, max: 1 },
    ),
  };
}

export function validateScoringInputValues(
  value: unknown,
): value is ScoringInputValues {
  try {
    parseScoringInputValues(value);
    return true;
  } catch {
    return false;
  }
}

export function parsePromptOptimizerRecommendation(
  value: unknown,
): PromptOptimizerRecommendation {
  const recommendation = parseObject(value, "Prompt optimizer recommendation");
  const action = parseLiteral(
    recommendation.action,
    "Prompt optimizer recommendation.action",
    PROMPT_OPTIMIZER_ACTIONS,
  );
  const recommendedPromptSetKey =
    recommendation.recommended_prompt_set_key === null ||
    typeof recommendation.recommended_prompt_set_key === "undefined"
      ? null
      : parsePromptSetKey(
          recommendation.recommended_prompt_set_key,
          "Prompt optimizer recommendation.recommended_prompt_set_key",
        );

  if (action === "promote_to_diagnostic" && recommendedPromptSetKey !== "diagnostic") {
    throw new Error(
      "Prompt optimizer recommendation.recommended_prompt_set_key must be diagnostic for promote_to_diagnostic.",
    );
  }

  if (
    action === "consider_for_next_core_version" &&
    recommendedPromptSetKey !== "core"
  ) {
    throw new Error(
      "Prompt optimizer recommendation.recommended_prompt_set_key must be core for consider_for_next_core_version.",
    );
  }

  if (
    action === "generate_more_exploratory_candidates" &&
    recommendedPromptSetKey !== null &&
    recommendedPromptSetKey !== "exploratory"
  ) {
    throw new Error(
      "Prompt optimizer recommendation.recommended_prompt_set_key must be exploratory when provided for generate_more_exploratory_candidates.",
    );
  }

  return {
    action,
    confidence: parseNumberInRange(
      recommendation.confidence,
      "Prompt optimizer recommendation.confidence",
      { min: 0, max: 1 },
    ),
    reason: parseNonEmptyString(
      recommendation.reason,
      "Prompt optimizer recommendation.reason",
    ),
    recommended_prompt_set_key: recommendedPromptSetKey,
    recommended_prompt_bucket:
      recommendation.recommended_prompt_bucket === null ||
      typeof recommendation.recommended_prompt_bucket === "undefined"
        ? null
        : parsePromptBucket(
            recommendation.recommended_prompt_bucket,
            "Prompt optimizer recommendation.recommended_prompt_bucket",
          ),
    projected_quality_score: parseNumberInRange(
      recommendation.projected_quality_score,
      "Prompt optimizer recommendation.projected_quality_score",
      { min: 0, max: 1, allowNull: true },
    ),
    notes: parseOptionalString(recommendation.notes),
  };
}

export function validatePromptOptimizerRecommendation(
  value: unknown,
): value is PromptOptimizerRecommendation {
  try {
    parsePromptOptimizerRecommendation(value);
    return true;
  } catch {
    return false;
  }
}
