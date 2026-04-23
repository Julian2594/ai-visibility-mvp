import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { parsePromptCandidateRecordRow } from "@/lib/prompt-candidate-validator";
import { parsePromptLibraryRecordRow } from "@/lib/prompt-library";
import { runPromptOptimizer } from "@/lib/prompt-optimizer";
import {
  scorePromptResult,
  scorePromptResults,
  type PromptScoringInput,
  type PromptScoreResult,
  type ScoringCompetitorResult,
  type ScoringRecommendationStrength,
  type ScoringSentiment,
} from "@/lib/scoring-engine";
import {
  validatePromptBucket,
  validatePromptRole,
  validatePromptSetKey,
  type PromptCandidate,
  type PromptLibraryRecord,
  type PromptRole,
  type PromptSetKey,
  type PromptSetVersion,
  type PromptSourceType,
} from "@/lib/prompt-v3-domain";
import {
  getPromptOptimizerRequiredAction,
  normalizeAdminEmail,
} from "@/lib/admin";

type QueryError = { message?: string } | null;
type JsonObject = Record<string, unknown>;

type PromptSetRow = {
  id: string;
  set_key: PromptSetKey;
  set_type: PromptRole;
  set_version: PromptSetVersion;
  name: string;
  description: string | null;
  status: string;
  compatibility_notes: string | null;
  selection_policy: JsonObject;
  created_at: string;
  updated_at: string;
};

type PromptSetItemRow = {
  id: string;
  prompt_set_id: string;
  prompt_library_id: string;
  role: PromptRole;
  prompt_bucket: PromptLibraryRecord["prompt_bucket"];
  counts_toward_visibility_score: boolean;
  weight: number;
  sort_order: number;
  created_at: string;
};

type PromptGenerationJobRow = {
  id: string;
  job_type: string;
  status: string;
  generator_version: string | null;
  model_provider: string | null;
  model_name: string | null;
  created_at: string;
  completed_at: string | null;
};

type PromptPerformanceRow = {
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
  relevance_score: number | null;
  discrimination_score: number | null;
  stability_score: number | null;
  evidence_richness_score: number | null;
  actionability_score: number | null;
  quality_score: number | null;
  recommendation: JsonObject;
  created_at: string;
};

type AdminRunRow = {
  id: string;
  project_id: string;
  status: string;
  mode: string;
  rule_version: string;
  kpi_schema_version: string | null;
  project_snapshot: JsonObject;
  rule_manifest_json: JsonObject;
  summary_json: JsonObject;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  created_at: string;
};

type AdminPromptRunResultRow = {
  id: string;
  analysis_item_id: string | null;
  prompt_library_id: string | null;
  prompt_candidate_id: string | null;
  prompt_set_id: string | null;
  prompt_set_item_id: string | null;
  prompt_set_key: PromptSetKey;
  prompt_set_version: PromptSetVersion;
  prompt_role: PromptRole;
  prompt_bucket: PromptLibraryRecord["prompt_bucket"];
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
  target_sentiment: string | null;
  recommendation_strength: string | null;
  competitor_mentions_count: number | null;
  competitor_results: ScoringCompetitorResult[];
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

type AdminAnalysisItemRow = {
  id: string;
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
  status: string;
  parsed_output: unknown;
  raw_output: string | null;
  created_at: string;
};

export type AdminPromptSetMember = PromptSetItemRow & {
  prompt_text: string | null;
  prompt_lifecycle_status: string | null;
  prompt_is_core: boolean;
};

export type AdminPromptSetOverview = PromptSetRow & {
  members: AdminPromptSetMember[];
};

export type AdminPromptCandidateEntry = PromptCandidate & {
  generation_job: PromptGenerationJobRow | null;
};

export type AdminPromptPerformanceEntry = PromptPerformanceRow & {
  prompt_text: string | null;
  prompt_bucket: PromptLibraryRecord["prompt_bucket"];
  sector_key: string | null;
};

export type AdminOptimizerPromptRecommendation = {
  prompt: PromptLibraryRecord;
  action: string;
  confidence: number;
  reason: string;
  notes: string | null;
  recommended_prompt_set_key: string | null;
  recommended_prompt_bucket: string | null;
  projected_quality_score: number | null;
  required_admin_action: string;
  governance: Record<string, unknown>;
  explanation: string[];
};

export type AdminOptimizerCoverageRecommendation = {
  scope: "bucket" | "sector_bucket";
  sector_key: string | null;
  prompt_bucket: string;
  active_prompt_count: number;
  total_times_used: number;
  action: string;
  confidence: number;
  reason: string;
  notes: string | null;
  required_admin_action: string;
  explanation: string[];
  governance: Record<string, unknown>;
};

export type AdminPromptOptimizerReport = {
  optimizer_version: string;
  prompt_recommendations: AdminOptimizerPromptRecommendation[];
  coverage_recommendations: AdminOptimizerCoverageRecommendation[];
};

export type AdminRunPromptResult = AdminPromptRunResultRow & {
  prompt_lineage: {
    prompt_library_id: string | null;
    prompt_candidate_id: string | null;
    prompt_set_id: string | null;
    prompt_set_item_id: string | null;
    prompt_set_key: PromptSetKey;
    prompt_set_version: PromptSetVersion;
    prompt_role: PromptRole;
    prompt_origin: PromptSourceType | null;
    counts_toward_visibility_score: boolean;
  };
  derived_score_breakdown: PromptScoreResult;
};

export type AdminRunDetail = {
  run: AdminRunRow;
  project_name: string;
  project_snapshot: JsonObject;
  summary_json: JsonObject;
  rule_manifest_json: JsonObject;
  run_score_breakdown: Record<string, unknown> | null;
  prompt_run_results: AdminRunPromptResult[];
  compatibility_analysis_items: AdminAnalysisItemRow[];
};

function formatSupabaseError(fallbackMessage: string, error: QueryError) {
  return error?.message ? `${fallbackMessage} ${error.message}` : fallbackMessage;
}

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

function readBoolean(value: unknown) {
  return value === true;
}

function readNumberOrNull(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : null;
  }

  return null;
}

function readNonNegativeInteger(value: unknown, label: string) {
  const numericValue = readNumberOrNull(value);

  if (numericValue === null || !Number.isInteger(numericValue) || numericValue < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return numericValue;
}

function readJsonObject(value: unknown) {
  return isObject(value) ? value : {};
}

function readJsonArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function readPromptBucket(value: unknown) {
  return validatePromptBucket(value) ? value : null;
}

function readPromptRole(value: unknown) {
  return validatePromptRole(value) ? value : "core";
}

function readPromptSetKey(value: unknown) {
  return validatePromptSetKey(value) ? value : "core";
}

function readRecommendationStrength(
  value: unknown,
): ScoringRecommendationStrength | null {
  const normalized = normalizeOptionalString(value);

  switch (normalized) {
    case "none":
    case "weak":
    case "moderate":
    case "strong":
    case "low":
    case "medium":
    case "high":
      return normalized;
    default:
      return null;
  }
}

function readSentiment(value: unknown): ScoringSentiment | null {
  const normalized = normalizeOptionalString(value);

  switch (normalized) {
    case "positive":
    case "neutral":
    case "mixed":
    case "negative":
    case "unknown":
      return normalized;
    default:
      return null;
  }
}

function readScoringCompetitorResults(value: unknown) {
  return readJsonArray(value)
    .filter((item): item is JsonObject => isObject(item))
    .map((item) => ({
      name: normalizeOptionalString(item.name) ?? "Unknown competitor",
      mentioned: item.mentioned === true,
      rank_position: readNumberOrNull(item.rank_position),
      recommendation_strength: readRecommendationStrength(
        item.recommendation_strength,
      ),
      sentiment: readSentiment(item.sentiment),
    }));
}

async function readRows<TData>(
  query: PromiseLike<{
    data: TData[] | null;
    error: QueryError;
  }>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data ?? [];
}

async function readMaybeSingle<TData>(
  query: PromiseLike<{
    data: TData | null;
    error: QueryError;
  }>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data;
}

function parsePromptSetRow(value: unknown): PromptSetRow {
  if (!isObject(value)) {
    throw new Error("Prompt set row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt set row.id"),
    set_key: readPromptSetKey(value.set_key),
    set_type: readPromptRole(value.set_type),
    set_version: normalizeRequiredString(
      value.set_version,
      "Prompt set row.set_version",
    ) as PromptSetVersion,
    name: normalizeRequiredString(value.name, "Prompt set row.name"),
    description: normalizeOptionalString(value.description),
    status: normalizeRequiredString(value.status, "Prompt set row.status"),
    compatibility_notes: normalizeOptionalString(value.compatibility_notes),
    selection_policy: readJsonObject(value.selection_policy),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt set row.created_at",
    ),
    updated_at: normalizeRequiredString(
      value.updated_at,
      "Prompt set row.updated_at",
    ),
  };
}

function parsePromptSetItemRow(value: unknown): PromptSetItemRow {
  if (!isObject(value)) {
    throw new Error("Prompt set item row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt set item row.id"),
    prompt_set_id: normalizeRequiredString(
      value.prompt_set_id,
      "Prompt set item row.prompt_set_id",
    ),
    prompt_library_id: normalizeRequiredString(
      value.prompt_library_id,
      "Prompt set item row.prompt_library_id",
    ),
    role: readPromptRole(value.role),
    prompt_bucket: readPromptBucket(value.prompt_bucket),
    counts_toward_visibility_score: readBoolean(
      value.counts_toward_visibility_score,
    ),
    weight: readNumberOrNull(value.weight) ?? 1,
    sort_order: readNonNegativeInteger(
      value.sort_order ?? 0,
      "Prompt set item row.sort_order",
    ),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt set item row.created_at",
    ),
  };
}

function parsePromptGenerationJobRow(value: unknown): PromptGenerationJobRow {
  if (!isObject(value)) {
    throw new Error("Prompt generation job row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt generation job row.id"),
    job_type: normalizeRequiredString(
      value.job_type,
      "Prompt generation job row.job_type",
    ),
    status: normalizeRequiredString(
      value.status,
      "Prompt generation job row.status",
    ),
    generator_version: normalizeOptionalString(value.generator_version),
    model_provider: normalizeOptionalString(value.model_provider),
    model_name: normalizeOptionalString(value.model_name),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt generation job row.created_at",
    ),
    completed_at: normalizeOptionalString(value.completed_at),
  };
}

function parsePromptPerformanceRow(value: unknown): PromptPerformanceRow {
  if (!isObject(value)) {
    throw new Error("Prompt performance row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt performance row.id"),
    prompt_library_id: normalizeRequiredString(
      value.prompt_library_id,
      "Prompt performance row.prompt_library_id",
    ),
    prompt_set_id: normalizeOptionalString(value.prompt_set_id),
    prompt_set_version: normalizeOptionalString(
      value.prompt_set_version,
    ) as PromptSetVersion | null,
    window_start: normalizeRequiredString(
      value.window_start,
      "Prompt performance row.window_start",
    ),
    window_end: normalizeRequiredString(
      value.window_end,
      "Prompt performance row.window_end",
    ),
    platform: normalizeOptionalString(value.platform),
    evaluator_version: normalizeOptionalString(value.evaluator_version),
    kpi_schema_version: normalizeOptionalString(value.kpi_schema_version),
    times_used: readNonNegativeInteger(
      value.times_used,
      "Prompt performance row.times_used",
    ),
    mention_rate: readNumberOrNull(value.mention_rate),
    recommendation_rate: readNumberOrNull(value.recommendation_rate),
    top_3_rate: readNumberOrNull(value.top_3_rate),
    top_recommendation_rate: readNumberOrNull(value.top_recommendation_rate),
    passing_mention_rate: readNumberOrNull(value.passing_mention_rate),
    average_target_rank: readNumberOrNull(value.average_target_rank),
    average_visibility_score: readNumberOrNull(value.average_visibility_score),
    average_competitor_mentions: readNumberOrNull(
      value.average_competitor_mentions,
    ),
    relevance_score: readNumberOrNull(value.relevance_score),
    discrimination_score: readNumberOrNull(value.discrimination_score),
    stability_score: readNumberOrNull(value.stability_score),
    evidence_richness_score: readNumberOrNull(value.evidence_richness_score),
    actionability_score: readNumberOrNull(value.actionability_score),
    quality_score: readNumberOrNull(value.quality_score),
    recommendation: readJsonObject(value.recommendation),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt performance row.created_at",
    ),
  };
}

function parseAdminRunRow(value: unknown): AdminRunRow {
  if (!isObject(value)) {
    throw new Error("Run row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Run row.id"),
    project_id: normalizeRequiredString(value.project_id, "Run row.project_id"),
    status: normalizeRequiredString(value.status, "Run row.status"),
    mode: normalizeRequiredString(value.mode, "Run row.mode"),
    rule_version: normalizeRequiredString(
      value.rule_version,
      "Run row.rule_version",
    ),
    kpi_schema_version: normalizeOptionalString(value.kpi_schema_version),
    project_snapshot: readJsonObject(value.project_snapshot),
    rule_manifest_json: readJsonObject(value.rule_manifest_json),
    summary_json: readJsonObject(value.summary_json),
    error_message: normalizeOptionalString(value.error_message),
    started_at: normalizeRequiredString(value.started_at, "Run row.started_at"),
    completed_at: normalizeOptionalString(value.completed_at),
    created_at: normalizeRequiredString(value.created_at, "Run row.created_at"),
  };
}

function parseAdminPromptRunResultRow(value: unknown): AdminPromptRunResultRow {
  if (!isObject(value)) {
    throw new Error("Prompt run result row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt run result row.id"),
    analysis_item_id: normalizeOptionalString(value.analysis_item_id),
    prompt_library_id: normalizeOptionalString(value.prompt_library_id),
    prompt_candidate_id: normalizeOptionalString(value.prompt_candidate_id),
    prompt_set_id: normalizeOptionalString(value.prompt_set_id),
    prompt_set_item_id: normalizeOptionalString(value.prompt_set_item_id),
    prompt_set_key: readPromptSetKey(value.prompt_set_key),
    prompt_set_version: normalizeRequiredString(
      value.prompt_set_version,
      "Prompt run result row.prompt_set_version",
    ) as PromptSetVersion,
    prompt_role: readPromptRole(value.prompt_role),
    prompt_bucket: readPromptBucket(value.prompt_bucket),
    prompt_origin: normalizeOptionalString(value.prompt_origin) as PromptSourceType | null,
    counts_toward_visibility_score: readBoolean(
      value.counts_toward_visibility_score,
    ),
    evaluator_version: normalizeRequiredString(
      value.evaluator_version,
      "Prompt run result row.evaluator_version",
    ),
    kpi_schema_version: normalizeRequiredString(
      value.kpi_schema_version,
      "Prompt run result row.kpi_schema_version",
    ),
    model_provider: normalizeOptionalString(value.model_provider),
    model_name: normalizeOptionalString(value.model_name),
    model_params: readJsonObject(value.model_params),
    prompt_text: normalizeRequiredString(
      value.prompt_text,
      "Prompt run result row.prompt_text",
    ),
    raw_answer: normalizeOptionalString(value.raw_answer),
    raw_citations: readJsonArray(value.raw_citations),
    evaluator_output: readJsonObject(value.evaluator_output),
    target_mentioned:
      typeof value.target_mentioned === "boolean" ? value.target_mentioned : null,
    target_rank_position: readNumberOrNull(value.target_rank_position),
    target_sentiment: normalizeOptionalString(value.target_sentiment),
    recommendation_strength: normalizeOptionalString(value.recommendation_strength),
    competitor_mentions_count: readNumberOrNull(value.competitor_mentions_count),
    competitor_results: readScoringCompetitorResults(value.competitor_results),
    owned_citation_count:
      readNonNegativeInteger(
        value.owned_citation_count ?? 0,
        "Prompt run result row.owned_citation_count",
      ) ?? 0,
    third_party_citation_count:
      readNonNegativeInteger(
        value.third_party_citation_count ?? 0,
        "Prompt run result row.third_party_citation_count",
      ) ?? 0,
    citation_count:
      readNonNegativeInteger(
        value.citation_count ?? 0,
        "Prompt run result row.citation_count",
      ) ?? 0,
    evidence_richness_score: readNumberOrNull(value.evidence_richness_score),
    actionability_score: readNumberOrNull(value.actionability_score),
    confidence_score: readNumberOrNull(value.confidence_score),
    visibility_score: readNumberOrNull(value.visibility_score),
    error_message: normalizeOptionalString(value.error_message),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt run result row.created_at",
    ),
  };
}

function parseAdminAnalysisItemRow(value: unknown): AdminAnalysisItemRow {
  if (!isObject(value)) {
    throw new Error("Analysis item row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Analysis item row.id"),
    prompt_key: normalizeRequiredString(value.prompt_key, "Analysis item row.prompt_key"),
    prompt_bucket: normalizeRequiredString(
      value.prompt_bucket,
      "Analysis item row.prompt_bucket",
    ),
    prompt_text: normalizeRequiredString(
      value.prompt_text,
      "Analysis item row.prompt_text",
    ),
    status: normalizeRequiredString(value.status, "Analysis item row.status"),
    parsed_output: value.parsed_output,
    raw_output: normalizeOptionalString(value.raw_output),
    created_at: normalizeRequiredString(
      value.created_at,
      "Analysis item row.created_at",
    ),
  };
}

function sortPromptLibraryRows(rows: PromptLibraryRecord[]) {
  return [...rows].sort(
    (left, right) =>
      right.created_at.localeCompare(left.created_at) ||
      left.prompt_text.localeCompare(right.prompt_text),
  );
}

function buildPromptScoringInput(
  row: AdminPromptRunResultRow,
): PromptScoringInput {
  if (row.error_message) {
    return {
      id: row.id,
      prompt_role: row.prompt_role,
      prompt_bucket: row.prompt_bucket,
      counts_toward_visibility_score: row.counts_toward_visibility_score,
      status: "failed",
      error: {
        code: "stored_prompt_error",
        message: row.error_message,
      },
    };
  }

  return {
    id: row.id,
    prompt_role: row.prompt_role,
    prompt_bucket: row.prompt_bucket,
    counts_toward_visibility_score: row.counts_toward_visibility_score,
    status: "completed",
    target_mentioned: row.target_mentioned === true,
    target_rank_position: row.target_rank_position,
    target_mention_type: normalizeOptionalString(
      row.evaluator_output.target_mention_type,
    ) as
      | "not_mentioned"
      | "passing_mention"
      | "recommended_option"
      | "top_recommendation"
      | null,
    recommendation_strength: row.recommendation_strength as
      | "none"
      | "weak"
      | "moderate"
      | "strong"
      | "low"
      | "medium"
      | "high"
      | null,
    target_sentiment: row.target_sentiment as
      | "positive"
      | "neutral"
      | "mixed"
      | "negative"
      | "unknown"
      | null,
    confidence_score: row.confidence_score,
    owned_citation_count: row.owned_citation_count,
    third_party_citation_count: row.third_party_citation_count,
    citation_count: row.citation_count,
    evidence_richness_score: row.evidence_richness_score,
    competitor_results: row.competitor_results,
  };
}

function projectNameFromSnapshot(snapshot: JsonObject) {
  const project = isObject(snapshot.project) ? snapshot.project : null;
  return normalizeOptionalString(project?.name) ?? "Project";
}

export async function listAdminPromptLibrary() {
  const client = createAdminClient();
  const rows = await readRows(
    client.from("prompt_library").select("*").order("created_at", { ascending: false }),
    "We could not read prompt_library rows for the admin page.",
  );

  return sortPromptLibraryRows(rows.map((row) => parsePromptLibraryRecordRow(row)));
}

export async function listAdminPromptSets() {
  const client = createAdminClient();
  const [setRows, itemRows, promptRows] = await Promise.all([
    readRows(
      client.from("prompt_sets").select("*").order("created_at", { ascending: false }),
      "We could not read prompt_sets for the admin page.",
    ),
    readRows(
      client
        .from("prompt_set_items")
        .select("*")
        .order("sort_order", { ascending: true }),
      "We could not read prompt_set_items for the admin page.",
    ),
    readRows(
      client
        .from("prompt_library")
        .select("id, prompt_text, lifecycle_status, is_core, prompt_bucket"),
      "We could not read prompt-library membership details for the admin page.",
    ),
  ]);

  const promptsById = new Map(
    promptRows
      .flatMap((row) =>
        isObject(row)
          ? [
              [
                normalizeRequiredString(row.id, "Prompt library lookup row.id"),
                {
                  prompt_text: normalizeRequiredString(
                    row.prompt_text,
                    "Prompt library lookup row.prompt_text",
                  ),
                  lifecycle_status: normalizeOptionalString(row.lifecycle_status),
                  is_core: row.is_core === true,
                  prompt_bucket: readPromptBucket(row.prompt_bucket),
                },
              ] as const,
            ]
          : [],
      ),
  );
  const membersBySetId = new Map<string, AdminPromptSetMember[]>();

  for (const item of itemRows.map((row) => parsePromptSetItemRow(row))) {
    const prompt = promptsById.get(item.prompt_library_id);
    const current = membersBySetId.get(item.prompt_set_id) ?? [];

    current.push({
      ...item,
      prompt_text: prompt?.prompt_text ?? null,
      prompt_lifecycle_status: prompt?.lifecycle_status ?? null,
      prompt_is_core: prompt?.is_core ?? false,
    });
    membersBySetId.set(item.prompt_set_id, current);
  }

  return setRows
    .map((row) => parsePromptSetRow(row))
    .map((setRow) => ({
      ...setRow,
      members: (membersBySetId.get(setRow.id) ?? []).sort(
        (left, right) =>
          left.sort_order - right.sort_order ||
          left.prompt_library_id.localeCompare(right.prompt_library_id),
      ),
    }))
    .sort(
      (left, right) =>
        left.set_key.localeCompare(right.set_key) ||
        right.set_version.localeCompare(left.set_version) ||
        right.created_at.localeCompare(left.created_at),
    );
}

export async function listAdminPromptCandidates() {
  const client = createAdminClient();
  const [candidateRows, jobRows] = await Promise.all([
    readRows(
      client
        .from("prompt_candidates")
        .select("*")
        .order("created_at", { ascending: false }),
      "We could not read prompt_candidates for the admin page.",
    ),
    readRows(
      client
        .from("prompt_generation_jobs")
        .select(
          "id, job_type, status, generator_version, model_provider, model_name, created_at, completed_at",
        )
        .order("created_at", { ascending: false }),
      "We could not read prompt_generation_jobs for the admin page.",
    ),
  ]);

  const jobsById = new Map(
    jobRows.map((row) => {
      const job = parsePromptGenerationJobRow(row);
      return [job.id, job] as const;
    }),
  );

  return candidateRows.map((row) => {
    const candidate = parsePromptCandidateRecordRow(row);

    return {
      ...candidate,
      generation_job: candidate.generation_job_id
        ? jobsById.get(candidate.generation_job_id) ?? null
        : null,
    } satisfies AdminPromptCandidateEntry;
  });
}

export async function listAdminPromptPerformance(
  promptLibraryId?: string | null,
) {
  const client = createAdminClient();
  let query = client
    .from("prompt_performance_rollups")
    .select("*")
    .order("created_at", { ascending: false });

  if (promptLibraryId) {
    query = query.eq("prompt_library_id", promptLibraryId);
  }

  const rollupRows = await readRows(
    query,
    "We could not read prompt_performance_rollups for the admin page.",
  );
  const promptIds = Array.from(
    new Set(
      rollupRows
        .map((row) =>
          isObject(row) ? normalizeOptionalString(row.prompt_library_id) : null,
        )
        .filter((row): row is string => Boolean(row)),
    ),
  );
  const promptRows =
    promptIds.length > 0
      ? await readRows(
          client
            .from("prompt_library")
            .select("id, prompt_text, prompt_bucket, sector_key")
            .in("id", promptIds),
          "We could not read prompt-library rows for performance rollups.",
        )
      : [];
  const promptsById = new Map(
    promptRows
      .flatMap((row) =>
        isObject(row)
          ? [
              [
                normalizeRequiredString(row.id, "Prompt performance lookup row.id"),
                {
                  prompt_text: normalizeRequiredString(
                    row.prompt_text,
                    "Prompt performance lookup row.prompt_text",
                  ),
                  prompt_bucket: readPromptBucket(row.prompt_bucket),
                  sector_key: normalizeOptionalString(row.sector_key),
                },
              ] as const,
            ]
          : [],
      ),
  );

  return rollupRows
    .map((row) => parsePromptPerformanceRow(row))
    .map((row) => ({
      ...row,
      prompt_text: promptsById.get(row.prompt_library_id)?.prompt_text ?? null,
      prompt_bucket: promptsById.get(row.prompt_library_id)?.prompt_bucket ?? null,
      sector_key: promptsById.get(row.prompt_library_id)?.sector_key ?? null,
    }))
    .sort(
      (left, right) =>
        (right.quality_score ?? -1) - (left.quality_score ?? -1) ||
        right.times_used - left.times_used ||
        right.created_at.localeCompare(left.created_at),
    );
}

export async function getAdminPromptOptimizerReport(): Promise<AdminPromptOptimizerReport> {
  const promptLibrary = await listAdminPromptLibrary();
  const optimizerReport = runPromptOptimizer({
    prompts: promptLibrary.map((prompt) => ({
      prompt_library_id: prompt.id,
      prompt_bucket: prompt.prompt_bucket,
      sector_key: prompt.sector_key,
      risk_flags: prompt.risk_flags,
      is_core: prompt.is_core,
      is_active: prompt.is_active,
      current_core_prompt_set_version: prompt.core_prompt_set_version,
      times_used: prompt.times_used,
      quality_score: prompt.quality_score,
      stability_score: prompt.stability_score,
      relevance_score: prompt.relevance_score,
    })),
  });
  const promptsById = new Map(promptLibrary.map((prompt) => [prompt.id, prompt]));
  const promptRecommendations = optimizerReport.prompt_recommendations.reduce<
    AdminOptimizerPromptRecommendation[]
  >((current, decision) => {
      const prompt = promptsById.get(decision.prompt_library_id);

      if (!prompt) {
        return current;
      }

      current.push({
        prompt,
        action: decision.recommendation.action,
        confidence: decision.recommendation.confidence,
        reason: decision.recommendation.reason,
        notes: decision.recommendation.notes,
        recommended_prompt_set_key:
          decision.recommendation.recommended_prompt_set_key,
        recommended_prompt_bucket:
          decision.recommendation.recommended_prompt_bucket,
        projected_quality_score:
          decision.recommendation.projected_quality_score,
        required_admin_action: getPromptOptimizerRequiredAction(
          decision.recommendation.action,
        ),
        governance: decision.governance,
        explanation: decision.explanation,
      });

      return current;
    }, []);

  return {
    optimizer_version: optimizerReport.optimizer_version,
    prompt_recommendations: promptRecommendations,
    coverage_recommendations: optimizerReport.coverage_recommendations.map(
      (recommendation) =>
        ({
          scope: recommendation.scope,
          sector_key: recommendation.sector_key,
          prompt_bucket: recommendation.prompt_bucket,
          active_prompt_count: recommendation.active_prompt_count,
          total_times_used: recommendation.total_times_used,
          action: recommendation.recommendation.action,
          confidence: recommendation.recommendation.confidence,
          reason: recommendation.recommendation.reason,
          notes: recommendation.recommendation.notes,
          required_admin_action: getPromptOptimizerRequiredAction(
            recommendation.recommendation.action,
          ),
          explanation: recommendation.explanation,
          governance: recommendation.governance,
        }) satisfies AdminOptimizerCoverageRecommendation,
    ),
  };
}

export async function getAdminRunDetail(runId: string) {
  const client = createAdminClient();
  const [runRow, promptRunResultRows, analysisItemRows] = await Promise.all([
    readMaybeSingle(
      client
        .from("analysis_runs")
        .select(
          "id, project_id, status, mode, rule_version, kpi_schema_version, project_snapshot, rule_manifest_json, summary_json, error_message, started_at, completed_at, created_at",
        )
        .eq("id", runId)
        .maybeSingle(),
      `We could not read analysis run ${runId}.`,
    ),
    readRows(
      client
        .from("prompt_run_results")
        .select("*")
        .eq("analysis_run_id", runId)
        .order("created_at", { ascending: true }),
      `We could not read prompt_run_results for run ${runId}.`,
    ),
    readRows(
      client
        .from("analysis_items")
        .select(
          "id, prompt_key, prompt_bucket, prompt_text, status, parsed_output, raw_output, created_at",
        )
        .eq("run_id", runId)
        .order("created_at", { ascending: true }),
      `We could not read analysis_items for run ${runId}.`,
    ),
  ]);

  if (!runRow) {
    return null;
  }

  const run = parseAdminRunRow(runRow);
  const parsedPromptRunResults = promptRunResultRows.map((row) =>
    parseAdminPromptRunResultRow(row),
  );
  const promptRunResults = parsedPromptRunResults.map((row) => ({
    ...row,
    prompt_lineage: {
      prompt_library_id: row.prompt_library_id,
      prompt_candidate_id: row.prompt_candidate_id,
      prompt_set_id: row.prompt_set_id,
      prompt_set_item_id: row.prompt_set_item_id,
      prompt_set_key: row.prompt_set_key,
      prompt_set_version: row.prompt_set_version,
      prompt_role: row.prompt_role,
      prompt_origin: row.prompt_origin,
      counts_toward_visibility_score: row.counts_toward_visibility_score,
    },
    derived_score_breakdown: scorePromptResult(buildPromptScoringInput(row)),
  }));
  const fallbackScoring =
    promptRunResults.length > 0
      ? scorePromptResults(
          parsedPromptRunResults.map((row) => buildPromptScoringInput(row)),
        )
      : null;
  const summaryJson = run.summary_json;
  const summaryBreakdown = isObject(summaryJson.v3_score_breakdown)
    ? summaryJson.v3_score_breakdown
    : fallbackScoring;

  return {
    run,
    project_name: projectNameFromSnapshot(run.project_snapshot),
    project_snapshot: run.project_snapshot,
    summary_json: summaryJson,
    rule_manifest_json: run.rule_manifest_json,
    run_score_breakdown: summaryBreakdown,
    prompt_run_results: promptRunResults,
    compatibility_analysis_items: analysisItemRows.map((row) =>
      parseAdminAnalysisItemRow(row),
    ),
  } satisfies AdminRunDetail;
}

export function formatAdminReviewerEmail(value: string | null | undefined) {
  return normalizeAdminEmail(value) ?? "admin";
}
