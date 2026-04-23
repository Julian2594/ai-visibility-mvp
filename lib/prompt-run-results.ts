import type { SupabaseClient } from "@supabase/supabase-js";

import type { NormalizedKpiFacts } from "./kpi-evaluation-engine.ts";
import {
  LEGACY_CORE_PROMPT_SET_KEY,
  LEGACY_CORE_PROMPT_SET_VERSION,
  LEGACY_PROMPT_SOURCE_TYPE,
} from "./prompt-rule-loader.ts";
import type { PromptScoreResult } from "./scoring-engine.ts";
import {
  PROMPT_SOURCE_TYPES,
  parsePromptRole,
  parsePromptSetKey,
  parsePromptSetVersion,
  type PromptRole,
  type PromptSetKey,
  type PromptSetVersion,
  type PromptSourceType,
} from "./prompt-v3-domain.ts";

type JsonObject = Record<string, unknown>;
type QueryError = { message?: string } | null;

type SupabaseMaybeSingleResult<TData> = PromiseLike<{
  data: TData | null;
  error: QueryError;
}>;

export type PromptRunResultsStorageClient = Pick<SupabaseClient, "from">;

export const LEGACY_ANALYSIS_EVALUATOR_VERSION = "analysis_normalizer_v1";
export const LEGACY_ANALYSIS_KPI_SCHEMA_VERSION = "analysis_item_result_v1";

export type PromptRunLineageInput = {
  prompt_set_key?: PromptSetKey | null;
  prompt_set_version?: PromptSetVersion | null;
  prompt_role?: PromptRole | null;
  prompt_origin?: PromptSourceType | null;
  counts_toward_visibility_score?: boolean | null;
  prompt_library_id?: string | null;
  prompt_candidate_id?: string | null;
  prompt_set_id?: string | null;
  prompt_set_item_id?: string | null;
};

export type ResolvedPromptRunLineage = {
  prompt_set_key: PromptSetKey;
  prompt_set_version: PromptSetVersion;
  prompt_role: PromptRole;
  prompt_origin: PromptSourceType;
  counts_toward_visibility_score: boolean;
  prompt_library_id: string | null;
  prompt_candidate_id: string | null;
  prompt_set_id: string | null;
  prompt_set_item_id: string | null;
};

export type CompletedAnalysisItemForPromptRunResult = {
  id: string;
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
  status: "completed";
  raw_output: string;
  parsed_output: {
    answer_text: string;
    target_mentioned: boolean;
    target_rank_position: number;
    competitor_mentions: Array<{
      name: string;
      mentioned: true;
      rank_position: number;
    }>;
    source_urls: string[];
    confidence_notes: string;
  };
  target_mentioned: boolean;
  target_rank_position: number | null;
  source_urls: string[];
};

export type FailedAnalysisItemForPromptRunResult = {
  id: string;
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
  status: "failed";
  raw_output: string;
  parsed_output: Record<string, unknown>;
  target_mentioned: false;
  target_rank_position: null;
  source_urls: [];
  error_message: string;
};

export type AnalysisItemForPromptRunResult =
  | CompletedAnalysisItemForPromptRunResult
  | FailedAnalysisItemForPromptRunResult;

export type PromptRunProviderOutput = {
  answer_text: string;
  source_urls: string[];
};

export type WritePromptRunResultFromAnalysisItemInput = {
  project_id: string;
  analysis_run_id: string;
  analysis_item: AnalysisItemForPromptRunResult;
  prompt?: PromptRunLineageInput;
  evaluator_version?: string | null;
  kpi_schema_version?: string | null;
  model_provider?: string | null;
  model_name?: string | null;
  model_params?: JsonObject | null;
  provider_output?: PromptRunProviderOutput | null;
  normalized_result?: NormalizedKpiFacts | null;
  prompt_scoring_result?: PromptScoreResult | null;
};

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

function normalizeModelParams(value: JsonObject | null | undefined) {
  if (value === null || typeof value === "undefined") {
    return {};
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("model_params must be an object when provided.");
  }

  return { ...value };
}

function parsePromptOrigin(value: unknown) {
  const normalized = normalizeOptionalString(value);

  if (!normalized) {
    return null;
  }

  if (!PROMPT_SOURCE_TYPES.includes(normalized as PromptSourceType)) {
    throw new Error(
      `Prompt origin must be one of: ${PROMPT_SOURCE_TYPES.join(", ")}.`,
    );
  }

  return normalized as PromptSourceType;
}

function buildDefaultPromptSetVersion(promptSetKey: PromptSetKey) {
  switch (promptSetKey) {
    case "core":
      return LEGACY_CORE_PROMPT_SET_VERSION;
    case "diagnostic":
      return "diagnostic_v1" as const;
    case "exploratory":
      return "exploratory_v1" as const;
    default:
      return LEGACY_CORE_PROMPT_SET_VERSION;
  }
}

export function resolvePromptRunLineage(
  input: PromptRunLineageInput = {},
): ResolvedPromptRunLineage {
  const promptCandidateId = normalizeOptionalString(input.prompt_candidate_id);
  const promptSetKey = input.prompt_set_key
    ? parsePromptSetKey(input.prompt_set_key, "Prompt lineage.prompt_set_key")
    : LEGACY_CORE_PROMPT_SET_KEY;
  const promptRole = input.prompt_role
    ? parsePromptRole(input.prompt_role, "Prompt lineage.prompt_role")
    : promptSetKey;
  const promptSetVersion = input.prompt_set_version
    ? parsePromptSetVersion(
        input.prompt_set_version,
        promptSetKey,
        "Prompt lineage.prompt_set_version",
      )
    : buildDefaultPromptSetVersion(promptSetKey);
  const promptOrigin =
    parsePromptOrigin(input.prompt_origin) ??
    (promptCandidateId ? "prompt_candidate" : LEGACY_PROMPT_SOURCE_TYPE);
  const requestedScoreEligibility =
    typeof input.counts_toward_visibility_score === "boolean"
      ? input.counts_toward_visibility_score
      : true;

  return {
    prompt_set_key: promptSetKey,
    prompt_set_version: promptSetVersion,
    prompt_role: promptRole,
    prompt_origin: promptOrigin,
    counts_toward_visibility_score:
      promptSetKey === "core" && promptRole === "core"
        ? requestedScoreEligibility
        : false,
    prompt_library_id: normalizeOptionalString(input.prompt_library_id),
    prompt_candidate_id: promptCandidateId,
    prompt_set_id: normalizeOptionalString(input.prompt_set_id),
    prompt_set_item_id: normalizeOptionalString(input.prompt_set_item_id),
  };
}

function rankScore(rankPosition: number | null) {
  if (typeof rankPosition !== "number" || rankPosition < 1 || rankPosition > 10) {
    return 0;
  }

  return (11 - rankPosition) / 10;
}

function buildLegacyPromptVisibilityScore(
  targetMentioned: boolean,
  targetRankPosition: number | null,
  citationCount: number,
) {
  return Math.round(
    100 *
      (0.5 * (targetMentioned ? 1 : 0) +
        0.3 * rankScore(targetRankPosition) +
        0.2 * (citationCount > 0 ? 1 : 0)),
  );
}

function buildCompletedResultPayload(
  input: WritePromptRunResultFromAnalysisItemInput & {
    analysis_item: CompletedAnalysisItemForPromptRunResult;
  },
) {
  const { analysis_item: item, normalized_result: normalizedResult } = input;

  if (normalizedResult) {
    const promptScore = input.prompt_scoring_result;

    return {
      raw_answer:
        input.provider_output?.answer_text ?? item.parsed_output.answer_text,
      raw_citations: [...normalizedResult.source_urls],
      evaluator_output: normalizedResult,
      target_mentioned: normalizedResult.target_mentioned,
      target_rank_position: normalizedResult.target_rank_position,
      target_sentiment: normalizedResult.target_sentiment,
      recommendation_strength: normalizedResult.recommendation_strength,
      competitor_mentions_count: normalizedResult.competitor_mentions_count,
      competitor_results: normalizedResult.competitor_results.map((competitor) => ({
        name: competitor.name,
        mentioned: competitor.mentioned,
        rank_position: competitor.rank_position,
        recommendation_strength: competitor.recommendation_strength,
        sentiment: competitor.sentiment,
      })),
      owned_citation_count: normalizedResult.owned_citation_count,
      third_party_citation_count: normalizedResult.third_party_citation_count,
      citation_count: normalizedResult.citation_count,
      evidence_richness_score: normalizedResult.evidence_richness_score,
      actionability_score: normalizedResult.actionability_score,
      confidence_score: normalizedResult.confidence_score,
      visibility_score:
        promptScore?.status === "scored"
          ? promptScore.target_visibility_score
          : buildLegacyPromptVisibilityScore(
              normalizedResult.target_mentioned,
              normalizedResult.target_rank_position,
              normalizedResult.citation_count,
            ),
      error_message: null,
    };
  }

  const competitorResults = item.parsed_output.competitor_mentions.map(
    (mention) => ({
      name: mention.name,
      mentioned: mention.mentioned,
      rank_position: mention.rank_position,
    }),
  );
  const citationCount = item.source_urls.length;

  return {
    raw_answer: item.parsed_output.answer_text,
    raw_citations: [...item.source_urls],
    evaluator_output: item.parsed_output,
    target_mentioned: item.target_mentioned,
    target_rank_position: item.target_rank_position,
    target_sentiment: null,
    recommendation_strength: null,
    competitor_mentions_count: competitorResults.length,
    competitor_results: competitorResults,
    owned_citation_count: 0,
    third_party_citation_count: citationCount,
    citation_count: citationCount,
    evidence_richness_score: null,
    actionability_score: null,
    confidence_score: null,
    visibility_score: buildLegacyPromptVisibilityScore(
      item.target_mentioned,
      item.target_rank_position,
      citationCount,
    ),
    error_message: null,
  };
}

function buildFailedResultPayload(
  input: WritePromptRunResultFromAnalysisItemInput & {
    analysis_item: FailedAnalysisItemForPromptRunResult;
  },
) {
  const { analysis_item: item } = input;

  return {
    raw_answer: input.provider_output?.answer_text ?? null,
    raw_citations: [...(input.provider_output?.source_urls ?? [])],
    evaluator_output: item.parsed_output,
    target_mentioned: false,
    target_rank_position: null,
    target_sentiment: null,
    recommendation_strength: null,
    competitor_mentions_count: 0,
    competitor_results: [],
    owned_citation_count: 0,
    third_party_citation_count: 0,
    citation_count: 0,
    evidence_richness_score: null,
    actionability_score: null,
    confidence_score: null,
    visibility_score: 0,
    error_message: item.error_message,
  };
}

function buildPromptRunResultPayload(
  input: WritePromptRunResultFromAnalysisItemInput,
) {
  const analysisItemId = normalizeRequiredString(
    input.analysis_item.id,
    "analysis_item.id",
  );
  const lineage = resolvePromptRunLineage(input.prompt);
  const evaluatorVersion =
    normalizeOptionalString(input.evaluator_version) ??
    LEGACY_ANALYSIS_EVALUATOR_VERSION;
  const kpiSchemaVersion =
    normalizeOptionalString(input.kpi_schema_version) ??
    LEGACY_ANALYSIS_KPI_SCHEMA_VERSION;
  const resultPayload =
    input.analysis_item.status === "completed"
      ? buildCompletedResultPayload(
          input as WritePromptRunResultFromAnalysisItemInput & {
            analysis_item: CompletedAnalysisItemForPromptRunResult;
          },
        )
      : buildFailedResultPayload(
          input as WritePromptRunResultFromAnalysisItemInput & {
            analysis_item: FailedAnalysisItemForPromptRunResult;
          },
        );

  return {
    project_id: normalizeRequiredString(input.project_id, "project_id"),
    analysis_run_id: normalizeRequiredString(
      input.analysis_run_id,
      "analysis_run_id",
    ),
    analysis_item_id: analysisItemId,
    prompt_library_id: lineage.prompt_library_id,
    prompt_candidate_id: lineage.prompt_candidate_id,
    prompt_set_id: lineage.prompt_set_id,
    prompt_set_item_id: lineage.prompt_set_item_id,
    prompt_set_key: lineage.prompt_set_key,
    prompt_set_version: lineage.prompt_set_version,
    prompt_role: lineage.prompt_role,
    prompt_bucket: normalizeOptionalString(input.analysis_item.prompt_bucket),
    prompt_origin: lineage.prompt_origin,
    counts_toward_visibility_score: lineage.counts_toward_visibility_score,
    evaluator_version: evaluatorVersion,
    kpi_schema_version: kpiSchemaVersion,
    model_provider: normalizeOptionalString(input.model_provider),
    model_name: normalizeOptionalString(input.model_name),
    model_params: normalizeModelParams(input.model_params),
    prompt_text: normalizeRequiredString(
      input.analysis_item.prompt_text,
      "analysis_item.prompt_text",
    ),
    ...resultPayload,
  };
}

export function createPromptRunResultsStore(
  client: PromptRunResultsStorageClient,
) {
  async function writeFromAnalysisItemResult(
    input: WritePromptRunResultFromAnalysisItemInput,
  ) {
    const payload = buildPromptRunResultPayload(input);
    const analysisItemId = payload.analysis_item_id;
    const existingRow = await readMaybeSingleRow(
      client
        .from("prompt_run_results")
        .select("id")
        .eq("analysis_item_id", analysisItemId)
        .maybeSingle(),
      `We could not check for an existing prompt_run_results row for analysis item ${analysisItemId}.`,
    );

    if (existingRow) {
      const { error } = await client
        .from("prompt_run_results")
        .update(payload)
        .eq("analysis_item_id", analysisItemId);

      if (error) {
        throw new Error(
          formatSupabaseError(
            `We could not update prompt_run_results for analysis item ${analysisItemId}.`,
            error,
          ),
        );
      }

      return;
    }

    const { error } = await client.from("prompt_run_results").insert(payload);

    if (error) {
      throw new Error(
        formatSupabaseError(
          `We could not insert prompt_run_results for analysis item ${analysisItemId}.`,
          error,
        ),
      );
    }
  }

  return {
    writeFromAnalysisItemResult,
  };
}
