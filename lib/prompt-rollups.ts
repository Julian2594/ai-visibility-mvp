import type { SupabaseClient } from "@supabase/supabase-js";

import { createPromptLibrary } from "./prompt-library.ts";
import { parsePromptSetVersion, type PromptSetVersion } from "./prompt-v3-domain.ts";

type JsonObject = Record<string, unknown>;
type QueryError = { message?: string } | null;

type SupabaseManyResult<TData> = PromiseLike<{
  data: TData[] | null;
  error: QueryError;
}>;

export type PromptRollupsStorageClient = Pick<SupabaseClient, "from">;

export const PROMPT_ROLLUP_VERSION = "prompt-rollup-v1";

export type RefreshPromptPerformanceRollupsInput = {
  window_start: string;
  window_end: string;
  prompt_library_id?: string | null;
  prompt_library_ids?: readonly string[];
  prompt_set_id?: string | null;
  prompt_set_version?: PromptSetVersion | null;
  evaluator_version?: string | null;
  kpi_schema_version?: string | null;
  platform?: string | null;
  update_prompt_library_quality?: boolean;
};

export type PromptRunResultForRollup = {
  id: string;
  prompt_library_id: string;
  prompt_set_id: string | null;
  prompt_set_version: PromptSetVersion;
  evaluator_version: string;
  kpi_schema_version: string;
  target_mentioned: boolean | null;
  target_rank_position: number | null;
  recommendation_strength: string | null;
  competitor_mentions_count: number | null;
  competitor_results: Array<{
    name: string;
    mentioned: boolean;
    rank_position: number | null;
    recommendation_strength: string | null;
  }>;
  citation_count: number;
  evidence_richness_score: number | null;
  actionability_score: number | null;
  confidence_score: number | null;
  visibility_score: number | null;
  error_message: string | null;
  evaluator_output: JsonObject;
  created_at: string;
};

export type PromptPerformanceMetrics = {
  times_used: number;
  mention_rate: number | null;
  recommendation_rate: number | null;
  top_3_rate: number | null;
  top_recommendation_rate: number | null;
  passing_mention_rate: number | null;
  average_target_rank: number | null;
  average_visibility_score: number | null;
  average_competitor_mentions: number | null;
  relevance_score: number | null;
  discrimination_score: number | null;
  stability_score: number | null;
  evidence_richness_score: number | null;
  actionability_score: number | null;
  quality_score: number | null;
};

export type PromptPerformanceRollupRecord = PromptPerformanceMetrics & {
  id: string;
  prompt_library_id: string;
  prompt_set_id: string | null;
  prompt_set_version: PromptSetVersion | null;
  window_start: string;
  window_end: string;
  platform: string | null;
  evaluator_version: string | null;
  kpi_schema_version: string | null;
  recommendation: JsonObject;
  created_at: string;
};

export type RefreshPromptPerformanceRollupsResult = {
  rollups: PromptPerformanceRollupRecord[];
  prompt_library_updates: string[];
};

type NormalizedRefreshInput = {
  window_start: string;
  window_end: string;
  prompt_library_ids: string[] | null;
  prompt_set_id: string | null;
  prompt_set_version: PromptSetVersion | null;
  evaluator_version: string | null;
  kpi_schema_version: string | null;
  platform: string | null;
  update_prompt_library_quality: boolean;
};

type AnswerStructureFlags = {
  has_clear_recommendations: boolean;
  has_comparison: boolean;
};

type RollupAggregate = {
  record: Omit<PromptPerformanceRollupRecord, "id" | "recommendation" | "created_at">;
  last_used_at: string;
};

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeRequiredString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.trim();

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

function readOptionalBoolean(value: unknown) {
  return typeof value === "boolean" ? value : null;
}

function readOptionalNumber(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(numericValue)) {
    throw new Error(`${label} must be a finite number or null.`);
  }

  return numericValue;
}

function readNonNegativeInteger(value: unknown, label: string) {
  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;

  if (!Number.isInteger(numericValue) || numericValue < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return numericValue;
}

function readPositiveIntegerOrNull(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;

  if (!Number.isInteger(numericValue) || numericValue < 1) {
    throw new Error(`${label} must be a positive integer or null.`);
  }

  return numericValue;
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

function readTimestamp(value: unknown, label: string) {
  const normalized = normalizeRequiredString(value, label);
  const timestamp = new Date(normalized);

  if (Number.isNaN(timestamp.valueOf())) {
    throw new Error(`${label} must be a valid timestamp string.`);
  }

  return timestamp.toISOString();
}

function normalizeDateOnly(value: unknown, label: string) {
  const normalized = normalizeRequiredString(value, label);

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return normalized;
  }

  const timestamp = new Date(normalized);

  if (Number.isNaN(timestamp.valueOf())) {
    throw new Error(`${label} must be a valid date string.`);
  }

  return timestamp.toISOString().slice(0, 10);
}

function formatSupabaseError(fallbackMessage: string, error: QueryError) {
  return error?.message ? `${fallbackMessage} ${error.message}` : fallbackMessage;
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

function roundTo(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clampZeroToOne(value: number) {
  if (!Number.isFinite(value)) {
    throw new Error("Expected a finite number.");
  }

  return Math.min(1, Math.max(0, value));
}

function average(values: readonly number[]) {
  if (!values.length) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values: readonly number[]) {
  if (values.length <= 1) {
    return 0;
  }

  const mean = average(values);

  if (mean === null) {
    return 0;
  }

  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;

  return Math.sqrt(variance);
}

function normalizeRecommendationStrength(value: unknown) {
  switch (normalizeOptionalString(value)?.toLowerCase()) {
    case "strong":
    case "high":
      return "strong" as const;
    case "moderate":
    case "medium":
      return "moderate" as const;
    case "weak":
    case "low":
      return "weak" as const;
    case "none":
      return "none" as const;
    default:
      return null;
  }
}

function normalizeMentionType(value: unknown) {
  switch (normalizeOptionalString(value)?.toLowerCase()) {
    case "passing_mention":
      return "passing_mention" as const;
    case "recommended_option":
      return "recommended_option" as const;
    case "top_recommendation":
      return "top_recommendation" as const;
    case "not_mentioned":
      return "not_mentioned" as const;
    default:
      return null;
  }
}

function parseCompetitorResults(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return [] as PromptRunResultForRollup["competitor_results"];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }

  return value.map((item, index) => {
    if (!isObject(item)) {
      throw new Error(`${label}[${index}] must be an object.`);
    }

    return {
      name: normalizeRequiredString(item.name, `${label}[${index}].name`),
      mentioned:
        typeof item.mentioned === "boolean" ? item.mentioned : Boolean(item.mentioned),
      rank_position: readPositiveIntegerOrNull(
        item.rank_position,
        `${label}[${index}].rank_position`,
      ),
      recommendation_strength: normalizeOptionalString(item.recommendation_strength),
    };
  });
}

function parsePromptRunResultRow(value: unknown): PromptRunResultForRollup {
  if (!isObject(value)) {
    throw new Error("prompt_run_results row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "prompt_run_results.id"),
    prompt_library_id: normalizeRequiredString(
      value.prompt_library_id,
      "prompt_run_results.prompt_library_id",
    ),
    prompt_set_id: normalizeOptionalString(value.prompt_set_id),
    prompt_set_version: parsePromptSetVersion(
      value.prompt_set_version,
      undefined,
      "prompt_run_results.prompt_set_version",
    ),
    evaluator_version: normalizeRequiredString(
      value.evaluator_version,
      "prompt_run_results.evaluator_version",
    ),
    kpi_schema_version: normalizeRequiredString(
      value.kpi_schema_version,
      "prompt_run_results.kpi_schema_version",
    ),
    target_mentioned: readOptionalBoolean(value.target_mentioned),
    target_rank_position: readPositiveIntegerOrNull(
      value.target_rank_position,
      "prompt_run_results.target_rank_position",
    ),
    recommendation_strength: normalizeOptionalString(value.recommendation_strength),
    competitor_mentions_count: readOptionalNumber(
      value.competitor_mentions_count,
      "prompt_run_results.competitor_mentions_count",
    ),
    competitor_results: parseCompetitorResults(
      value.competitor_results,
      "prompt_run_results.competitor_results",
    ),
    citation_count: readNonNegativeInteger(
      value.citation_count ?? 0,
      "prompt_run_results.citation_count",
    ),
    evidence_richness_score: readOptionalNumber(
      value.evidence_richness_score,
      "prompt_run_results.evidence_richness_score",
    ),
    actionability_score: readOptionalNumber(
      value.actionability_score,
      "prompt_run_results.actionability_score",
    ),
    confidence_score: readOptionalNumber(
      value.confidence_score,
      "prompt_run_results.confidence_score",
    ),
    visibility_score: readOptionalNumber(
      value.visibility_score,
      "prompt_run_results.visibility_score",
    ),
    error_message: normalizeOptionalString(value.error_message),
    evaluator_output: readJsonObject(
      value.evaluator_output,
      "prompt_run_results.evaluator_output",
    ),
    created_at: readTimestamp(value.created_at, "prompt_run_results.created_at"),
  };
}

function parsePromptPerformanceRollupRow(value: unknown): PromptPerformanceRollupRecord {
  if (!isObject(value)) {
    throw new Error("prompt_performance_rollups row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "prompt_performance_rollups.id"),
    prompt_library_id: normalizeRequiredString(
      value.prompt_library_id,
      "prompt_performance_rollups.prompt_library_id",
    ),
    prompt_set_id: normalizeOptionalString(value.prompt_set_id),
    prompt_set_version:
      value.prompt_set_version === null || typeof value.prompt_set_version === "undefined"
        ? null
        : parsePromptSetVersion(
            value.prompt_set_version,
            undefined,
            "prompt_performance_rollups.prompt_set_version",
          ),
    window_start: normalizeDateOnly(
      value.window_start,
      "prompt_performance_rollups.window_start",
    ),
    window_end: normalizeDateOnly(
      value.window_end,
      "prompt_performance_rollups.window_end",
    ),
    platform: normalizeOptionalString(value.platform),
    evaluator_version: normalizeOptionalString(value.evaluator_version),
    kpi_schema_version: normalizeOptionalString(value.kpi_schema_version),
    times_used: readNonNegativeInteger(
      value.times_used,
      "prompt_performance_rollups.times_used",
    ),
    mention_rate: readOptionalNumber(
      value.mention_rate,
      "prompt_performance_rollups.mention_rate",
    ),
    recommendation_rate: readOptionalNumber(
      value.recommendation_rate,
      "prompt_performance_rollups.recommendation_rate",
    ),
    top_3_rate: readOptionalNumber(
      value.top_3_rate,
      "prompt_performance_rollups.top_3_rate",
    ),
    top_recommendation_rate: readOptionalNumber(
      value.top_recommendation_rate,
      "prompt_performance_rollups.top_recommendation_rate",
    ),
    passing_mention_rate: readOptionalNumber(
      value.passing_mention_rate,
      "prompt_performance_rollups.passing_mention_rate",
    ),
    average_target_rank: readOptionalNumber(
      value.average_target_rank,
      "prompt_performance_rollups.average_target_rank",
    ),
    average_visibility_score: readOptionalNumber(
      value.average_visibility_score,
      "prompt_performance_rollups.average_visibility_score",
    ),
    average_competitor_mentions: readOptionalNumber(
      value.average_competitor_mentions,
      "prompt_performance_rollups.average_competitor_mentions",
    ),
    relevance_score: readOptionalNumber(
      value.relevance_score,
      "prompt_performance_rollups.relevance_score",
    ),
    discrimination_score: readOptionalNumber(
      value.discrimination_score,
      "prompt_performance_rollups.discrimination_score",
    ),
    stability_score: readOptionalNumber(
      value.stability_score,
      "prompt_performance_rollups.stability_score",
    ),
    evidence_richness_score: readOptionalNumber(
      value.evidence_richness_score,
      "prompt_performance_rollups.evidence_richness_score",
    ),
    actionability_score: readOptionalNumber(
      value.actionability_score,
      "prompt_performance_rollups.actionability_score",
    ),
    quality_score: readOptionalNumber(
      value.quality_score,
      "prompt_performance_rollups.quality_score",
    ),
    recommendation: readJsonObject(
      value.recommendation,
      "prompt_performance_rollups.recommendation",
    ),
    created_at: readTimestamp(
      value.created_at,
      "prompt_performance_rollups.created_at",
    ),
  };
}

function normalizeRefreshInput(
  input: RefreshPromptPerformanceRollupsInput,
): NormalizedRefreshInput {
  const promptLibraryIds = Array.from(
    new Set(
      [
        input.prompt_library_id,
        ...(input.prompt_library_ids ?? []),
      ]
        .map((value) => normalizeOptionalString(value))
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const windowStart = normalizeDateOnly(input.window_start, "window_start");
  const windowEnd = normalizeDateOnly(input.window_end, "window_end");

  if (windowEnd < windowStart) {
    throw new Error("window_end must be on or after window_start.");
  }

  return {
    window_start: windowStart,
    window_end: windowEnd,
    prompt_library_ids: promptLibraryIds.length ? promptLibraryIds : null,
    prompt_set_id: normalizeOptionalString(input.prompt_set_id),
    prompt_set_version:
      input.prompt_set_version === null || typeof input.prompt_set_version === "undefined"
        ? null
        : parsePromptSetVersion(input.prompt_set_version, undefined, "prompt_set_version"),
    evaluator_version: normalizeOptionalString(input.evaluator_version),
    kpi_schema_version: normalizeOptionalString(input.kpi_schema_version),
    platform: normalizeOptionalString(input.platform),
    update_prompt_library_quality: Boolean(input.update_prompt_library_quality),
  };
}

function getCreatedAtDateKey(value: string) {
  return value.slice(0, 10);
}

function matchesRefreshFilters(
  row: PromptRunResultForRollup,
  input: NormalizedRefreshInput,
) {
  if (
    input.prompt_library_ids &&
    !input.prompt_library_ids.includes(row.prompt_library_id)
  ) {
    return false;
  }

  if (input.prompt_set_id !== null && row.prompt_set_id !== input.prompt_set_id) {
    return false;
  }

  if (
    input.prompt_set_version !== null &&
    row.prompt_set_version !== input.prompt_set_version
  ) {
    return false;
  }

  if (
    input.evaluator_version !== null &&
    row.evaluator_version !== input.evaluator_version
  ) {
    return false;
  }

  if (
    input.kpi_schema_version !== null &&
    row.kpi_schema_version !== input.kpi_schema_version
  ) {
    return false;
  }

  const createdAtDate = getCreatedAtDateKey(row.created_at);

  return createdAtDate >= input.window_start && createdAtDate <= input.window_end;
}

function getMentionType(row: PromptRunResultForRollup) {
  return normalizeMentionType(row.evaluator_output.target_mention_type);
}

function getAnswerStructureFlags(row: PromptRunResultForRollup): AnswerStructureFlags {
  const answerStructure = isObject(row.evaluator_output.answer_structure)
    ? row.evaluator_output.answer_structure
    : null;

  return {
    has_clear_recommendations:
      answerStructure?.has_clear_recommendations === true,
    has_comparison: answerStructure?.has_comparison === true,
  };
}

function isRecommendedRow(row: PromptRunResultForRollup) {
  const mentionType = getMentionType(row);

  if (
    mentionType === "recommended_option" ||
    mentionType === "top_recommendation"
  ) {
    return true;
  }

  const recommendationStrength = normalizeRecommendationStrength(
    row.recommendation_strength,
  );

  return (
    recommendationStrength === "strong" || recommendationStrength === "moderate"
  );
}

function isTopRecommendationRow(row: PromptRunResultForRollup) {
  const mentionType = getMentionType(row);

  if (mentionType === "top_recommendation") {
    return true;
  }

  return isRecommendedRow(row) && row.target_rank_position === 1;
}

function isPassingMentionRow(row: PromptRunResultForRollup) {
  const mentionType = getMentionType(row);

  if (mentionType === "passing_mention") {
    return true;
  }

  return row.target_mentioned === true && !isRecommendedRow(row);
}

function hasComparisonSignal(row: PromptRunResultForRollup) {
  const answerStructure = getAnswerStructureFlags(row);

  return (
    answerStructure.has_comparison ||
    Number(row.competitor_mentions_count ?? 0) > 0 ||
    row.competitor_results.length > 0
  );
}

function hasClearRecommendationSignal(row: PromptRunResultForRollup) {
  const answerStructure = getAnswerStructureFlags(row);
  const competitorRecommendation = row.competitor_results.some((competitor) => {
    const strength = normalizeRecommendationStrength(
      competitor.recommendation_strength,
    );

    return strength === "strong" || strength === "moderate";
  });

  return (
    answerStructure.has_clear_recommendations ||
    isRecommendedRow(row) ||
    competitorRecommendation
  );
}

function hasRankCoverageSignal(row: PromptRunResultForRollup) {
  if (
    typeof row.target_rank_position === "number" &&
    row.target_rank_position > 0
  ) {
    return true;
  }

  return row.competitor_results.some(
    (competitor) =>
      typeof competitor.rank_position === "number" && competitor.rank_position > 0,
  );
}

function getPerRowEvidenceScore(row: PromptRunResultForRollup) {
  if (row.error_message) {
    return 0;
  }

  if (typeof row.evidence_richness_score === "number") {
    return clampZeroToOne(row.evidence_richness_score);
  }

  return clampZeroToOne(row.citation_count / 3);
}

function getPerRowActionabilityScore(row: PromptRunResultForRollup) {
  if (row.error_message) {
    return 0;
  }

  if (typeof row.actionability_score === "number") {
    return clampZeroToOne(row.actionability_score);
  }

  const answerStructure = getAnswerStructureFlags(row);

  if (answerStructure.has_clear_recommendations) {
    return 0.75;
  }

  if (answerStructure.has_comparison || hasComparisonSignal(row)) {
    return 0.55;
  }

  if (row.target_mentioned) {
    return 0.25;
  }

  return 0;
}

function calculateBinaryConsistencyRate(
  positiveCount: number,
  denominator: number,
) {
  if (denominator <= 0) {
    return 0;
  }

  const rate = positiveCount / denominator;
  return clampZeroToOne(1 - 4 * rate * (1 - rate));
}

function calculateVisibilityConsistency(rows: readonly PromptRunResultForRollup[]) {
  const visibilityValues = rows
    .map((row) =>
      typeof row.visibility_score === "number"
        ? clampZeroToOne(row.visibility_score / 100)
        : row.error_message
          ? 0
          : null,
    )
    .filter((value): value is number => typeof value === "number");

  if (visibilityValues.length <= 1) {
    return 1;
  }

  return clampZeroToOne(1 - standardDeviation(visibilityValues) / 0.35);
}

export function computePromptPerformanceMetrics(
  rows: readonly PromptRunResultForRollup[],
): PromptPerformanceMetrics {
  if (!rows.length) {
    throw new Error("Prompt performance metrics require at least one prompt run result.");
  }

  const timesUsed = rows.length;
  const mentionCount = rows.filter((row) => row.target_mentioned === true).length;
  const recommendationCount = rows.filter((row) => isRecommendedRow(row)).length;
  const topThreeCount = rows.filter(
    (row) =>
      typeof row.target_rank_position === "number" &&
      row.target_rank_position >= 1 &&
      row.target_rank_position <= 3,
  ).length;
  const topRecommendationCount = rows.filter((row) =>
    isTopRecommendationRow(row),
  ).length;
  const passingMentionCount = rows.filter((row) =>
    isPassingMentionRow(row),
  ).length;
  const targetRanks = rows.flatMap((row) =>
    typeof row.target_rank_position === "number" && row.target_rank_position > 0
      ? [row.target_rank_position]
      : [],
  );
  const visibilityValues = rows.flatMap((row) =>
    typeof row.visibility_score === "number" ? [row.visibility_score] : [],
  );
  const averageCompetitorMentions =
    average(rows.map((row) => Math.max(0, row.competitor_mentions_count ?? 0))) ?? 0;
  const evidenceRichnessScore =
    average(rows.map((row) => getPerRowEvidenceScore(row))) ?? 0;
  const actionabilityScore =
    average(rows.map((row) => getPerRowActionabilityScore(row))) ?? 0;
  const clearRecommendationRate =
    rows.filter((row) => hasClearRecommendationSignal(row)).length / timesUsed;
  const comparisonRate =
    rows.filter((row) => hasComparisonSignal(row)).length / timesUsed;
  const rankCoverageRate =
    rows.filter((row) => hasRankCoverageSignal(row)).length / timesUsed;
  const completedRate =
    rows.filter((row) => !row.error_message).length / timesUsed;
  const sampleSizeConfidence = 1 - 1 / (timesUsed + 1);
  const mentionConsistency = calculateBinaryConsistencyRate(mentionCount, timesUsed);
  const recommendationConsistency = calculateBinaryConsistencyRate(
    recommendationCount,
    timesUsed,
  );
  const visibilityConsistency = calculateVisibilityConsistency(rows);
  const competitorCoverageScore = clampZeroToOne(averageCompetitorMentions / 3);
  const relevanceScore = clampZeroToOne(
    0.3 * clearRecommendationRate +
      0.25 * comparisonRate +
      0.25 * evidenceRichnessScore +
      0.2 * actionabilityScore,
  );
  const discriminationScore = clampZeroToOne(
    0.4 * comparisonRate +
      0.35 * rankCoverageRate +
      0.25 * competitorCoverageScore,
  );
  const stabilityScore = clampZeroToOne(
    0.3 * completedRate +
      0.25 * sampleSizeConfidence +
      0.25 * visibilityConsistency +
      0.2 * ((mentionConsistency + recommendationConsistency) / 2),
  );
  const qualityScore = clampZeroToOne(
    0.3 * relevanceScore +
      0.2 * discriminationScore +
      0.2 * stabilityScore +
      0.15 * evidenceRichnessScore +
      0.15 * actionabilityScore,
  );

  return {
    times_used: timesUsed,
    mention_rate: roundTo(mentionCount / timesUsed, 4),
    recommendation_rate: roundTo(recommendationCount / timesUsed, 4),
    top_3_rate: roundTo(topThreeCount / timesUsed, 4),
    top_recommendation_rate: roundTo(topRecommendationCount / timesUsed, 4),
    passing_mention_rate: roundTo(passingMentionCount / timesUsed, 4),
    average_target_rank:
      targetRanks.length > 0 ? roundTo(average(targetRanks) ?? 0, 4) : null,
    average_visibility_score:
      visibilityValues.length > 0
        ? roundTo(average(visibilityValues) ?? 0, 2)
        : null,
    average_competitor_mentions: roundTo(averageCompetitorMentions, 4),
    relevance_score: roundTo(relevanceScore, 4),
    discrimination_score: roundTo(discriminationScore, 4),
    stability_score: roundTo(stabilityScore, 4),
    evidence_richness_score: roundTo(evidenceRichnessScore, 4),
    actionability_score: roundTo(actionabilityScore, 4),
    quality_score: roundTo(qualityScore, 4),
  };
}

function buildRollupAggregate(
  rows: readonly PromptRunResultForRollup[],
  input: NormalizedRefreshInput,
): RollupAggregate {
  if (!rows.length) {
    throw new Error("A rollup aggregate requires at least one prompt run result.");
  }

  const metrics = computePromptPerformanceMetrics(rows);
  const promptLibraryId = rows[0]?.prompt_library_id;
  const promptSetId = rows[0]?.prompt_set_id ?? null;
  const promptSetVersion = rows[0]?.prompt_set_version ?? null;
  const evaluatorVersion = rows[0]?.evaluator_version ?? null;
  const kpiSchemaVersion = rows[0]?.kpi_schema_version ?? null;
  const lastUsedAt = [...rows]
    .map((row) => row.created_at)
    .sort((left, right) => left.localeCompare(right))
    .at(-1);

  if (!promptLibraryId || !promptSetVersion || !lastUsedAt) {
    throw new Error(
      "Rollup aggregation requires prompt_library_id, prompt_set_version, and created_at.",
    );
  }

  return {
    record: {
      prompt_library_id: promptLibraryId,
      prompt_set_id: promptSetId,
      prompt_set_version: promptSetVersion,
      window_start: input.window_start,
      window_end: input.window_end,
      platform: input.platform,
      evaluator_version: evaluatorVersion,
      kpi_schema_version: kpiSchemaVersion,
      ...metrics,
    },
    last_used_at: lastUsedAt,
  };
}

function groupRowsForRollups(
  rows: readonly PromptRunResultForRollup[],
): PromptRunResultForRollup[][] {
  const groups = new Map<string, PromptRunResultForRollup[]>();

  for (const row of rows) {
    const key = [
      row.prompt_library_id,
      row.prompt_set_id ?? "",
      row.prompt_set_version,
      row.evaluator_version,
      row.kpi_schema_version,
    ].join("::");
    const current = groups.get(key) ?? [];

    current.push(row);
    groups.set(key, current);
  }

  return Array.from(groups.values()).sort((left, right) => {
    const leftKey = [
      left[0]?.prompt_library_id ?? "",
      left[0]?.prompt_set_version ?? "",
      left[0]?.evaluator_version ?? "",
      left[0]?.kpi_schema_version ?? "",
    ].join("::");
    const rightKey = [
      right[0]?.prompt_library_id ?? "",
      right[0]?.prompt_set_version ?? "",
      right[0]?.evaluator_version ?? "",
      right[0]?.kpi_schema_version ?? "",
    ].join("::");

    return leftKey.localeCompare(rightKey);
  });
}

async function readPromptRunResults(
  client: PromptRollupsStorageClient,
) {
  const rows = await readRows(
    client.from("prompt_run_results").select("*"),
    "We could not read prompt_run_results for rollup refresh.",
  );

  return rows
    .filter((row) => isObject(row) && normalizeOptionalString(row.prompt_library_id))
    .map((row) => parsePromptRunResultRow(row));
}

function assertPromptLibraryQualitySyncSafe(
  allRows: readonly PromptRunResultForRollup[],
  selectedRows: readonly PromptRunResultForRollup[],
  input: NormalizedRefreshInput,
) {
  if (!input.update_prompt_library_quality) {
    return;
  }

  if (!input.evaluator_version || !input.kpi_schema_version) {
    throw new Error(
      "Prompt library quality sync requires explicit evaluator_version and kpi_schema_version filters.",
    );
  }

  if (input.prompt_set_id || input.prompt_set_version) {
    throw new Error(
      "Prompt library quality sync cannot run against a prompt-set-scoped slice.",
    );
  }

  if (input.platform) {
    throw new Error(
      "Prompt library quality sync requires platform to be null so library quality stays platform-agnostic.",
    );
  }

  const rowsByPromptLibraryId = new Map<string, PromptRunResultForRollup[]>();

  for (const row of selectedRows) {
    const current = rowsByPromptLibraryId.get(row.prompt_library_id) ?? [];

    current.push(row);
    rowsByPromptLibraryId.set(row.prompt_library_id, current);
  }

  for (const [promptLibraryId, promptRows] of rowsByPromptLibraryId.entries()) {
    const allCanonicalRows = allRows.filter(
      (row) =>
        row.prompt_library_id === promptLibraryId &&
        row.evaluator_version === input.evaluator_version &&
        row.kpi_schema_version === input.kpi_schema_version,
    );

    if (!allCanonicalRows.length) {
      throw new Error(
        `Prompt library quality sync could not find canonical rows for prompt ${promptLibraryId}.`,
      );
    }

    const earliestDate = allCanonicalRows
      .map((row) => getCreatedAtDateKey(row.created_at))
      .sort()[0];
    const latestDate = allCanonicalRows
      .map((row) => getCreatedAtDateKey(row.created_at))
      .sort()
      .at(-1);

    if (!earliestDate || !latestDate) {
      throw new Error(
        `Prompt library quality sync could not determine the canonical date window for prompt ${promptLibraryId}.`,
      );
    }

    if (input.window_start > earliestDate || input.window_end < latestDate) {
      throw new Error(
        `Prompt library quality sync requires an all-time window for prompt ${promptLibraryId}.`,
      );
    }

    if (promptRows.length !== allCanonicalRows.length) {
      throw new Error(
        `Prompt library quality sync requires the selected rows to cover every canonical run for prompt ${promptLibraryId}.`,
      );
    }
  }
}

async function syncPromptLibraryQualityFields(
  client: PromptRollupsStorageClient,
  allRows: readonly PromptRunResultForRollup[],
  selectedRows: readonly PromptRunResultForRollup[],
  input: NormalizedRefreshInput,
) {
  if (!input.update_prompt_library_quality || !selectedRows.length) {
    return [] as string[];
  }

  assertPromptLibraryQualitySyncSafe(allRows, selectedRows, input);

  const promptLibrary = createPromptLibrary(client);
  const rowsByPromptLibraryId = new Map<string, PromptRunResultForRollup[]>();

  for (const row of selectedRows) {
    const current = rowsByPromptLibraryId.get(row.prompt_library_id) ?? [];

    current.push(row);
    rowsByPromptLibraryId.set(row.prompt_library_id, current);
  }

  const updatedPromptIds: string[] = [];

  for (const [promptLibraryId, promptRows] of rowsByPromptLibraryId.entries()) {
    const aggregate = buildRollupAggregate(promptRows, input);

    await promptLibrary.updatePromptQualityFields(promptLibraryId, {
      quality_score: aggregate.record.quality_score,
      relevance_score: aggregate.record.relevance_score,
      discrimination_score: aggregate.record.discrimination_score,
      stability_score: aggregate.record.stability_score,
      evidence_richness_score: aggregate.record.evidence_richness_score,
      actionability_score: aggregate.record.actionability_score,
      times_used: aggregate.record.times_used,
      last_used_at: aggregate.last_used_at,
    });
    updatedPromptIds.push(promptLibraryId);
  }

  return updatedPromptIds.sort((left, right) => left.localeCompare(right));
}

export function createPromptRollupsStore(client: PromptRollupsStorageClient) {
  async function refreshRollups(
    input: RefreshPromptPerformanceRollupsInput,
  ): Promise<RefreshPromptPerformanceRollupsResult> {
    const normalizedInput = normalizeRefreshInput(input);
    const allRows = await readPromptRunResults(client);
    const selectedRows = allRows.filter((row) =>
      matchesRefreshFilters(row, normalizedInput),
    );

    if (!selectedRows.length) {
      return {
        rollups: [],
        prompt_library_updates: [],
      };
    }

    const aggregates = groupRowsForRollups(selectedRows).map((group) =>
      buildRollupAggregate(group, normalizedInput),
    );
    const payloads = aggregates.map((aggregate) => aggregate.record);
    const upsertedRows = await readRows(
      client
        .from("prompt_performance_rollups")
        .upsert(payloads, {
          onConflict:
            "prompt_library_id,prompt_set_id,prompt_set_version,window_start,window_end,platform,evaluator_version,kpi_schema_version",
        })
        .select("*"),
      "We could not upsert prompt_performance_rollups rows.",
    );
    const promptLibraryUpdates = await syncPromptLibraryQualityFields(
      client,
      allRows,
      selectedRows,
      normalizedInput,
    );

    return {
      rollups: upsertedRows.map((row) => parsePromptPerformanceRollupRow(row)),
      prompt_library_updates: promptLibraryUpdates,
    };
  }

  return {
    refreshRollups,
  };
}
