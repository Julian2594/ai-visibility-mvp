import { readFileSync } from "node:fs";
import path from "node:path";

import type { CompetitorRecord, ProjectRecord } from "./projects.ts";

type JsonSchemaObject = {
  type: "object";
  properties: Record<string, unknown>;
  required: readonly string[];
  additionalProperties: boolean;
};

type StructuredResponseRequest = {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  schemaName: string;
  schema: JsonSchemaObject;
  tools?: ReadonlyArray<Record<string, unknown>>;
};

type StructuredResponseDependency = <TParsed>(
  request: StructuredResponseRequest,
) => Promise<{
  rawOutputText: string;
  parsedOutput: TParsed;
}>;

type KpiEvaluationEngineDependencies = {
  requestStructuredResponse: StructuredResponseDependency;
  loadTemplate: () => string;
};

type ResolvedCitationContextItem = {
  url: string | null;
  domain: string | null;
  title: string | null;
  snippet: string | null;
};

type ResolvedProjectInput = {
  name: string;
  aliases: string[];
  targetDomain: string | null;
  ownedDomains: string[];
};

type ResolvedCompetitorInput = {
  name: string;
  aliases: string[];
  domain: string | null;
};

type ResolvedKpiEvaluationInput = {
  customerSearchPrompt: string;
  aiAnswer: string;
  project: ResolvedProjectInput;
  competitors: ResolvedCompetitorInput[];
  citationData: ResolvedCitationContextItem[];
  model: string;
};

type RawKpiEvaluatorTarget = {
  mentioned: boolean;
  mention_type: MentionType;
  rank_position: number | null;
  sentiment: Sentiment;
  recommendation_strength: RecommendationStrength;
  confidence: number;
  evidence_text: string | null;
};

type RawKpiEvaluatorCompetitor = {
  name: string;
  mentioned: boolean;
  rank_position: number | null;
  sentiment: Sentiment;
  recommendation_strength: RecommendationStrength;
  evidence_text: string | null;
};

type RawKpiEvaluatorCitationItem = {
  url: string;
  domain: string;
  is_owned_by_target: boolean;
  supports_target: boolean;
  supports_competitor: boolean;
};

type RawKpiEvaluatorCitations = {
  has_citations: boolean;
  citation_count: number;
  owned_citation_count: number;
  third_party_citation_count: number;
  items: RawKpiEvaluatorCitationItem[];
};

type RawKpiEvaluatorAnswerStructure = {
  is_ranked_list: boolean;
  has_clear_recommendations: boolean;
  has_comparison: boolean;
  has_local_context: boolean;
  has_price_context: boolean;
  has_review_or_trust_context: boolean;
};

type RawKpiEvaluatorScoreInputs = {
  evidence_richness_score: number;
  actionability_score: number;
  ambiguity_score: number;
  confidence_score: number;
};

export type RawKpiEvaluatorResponse = {
  target: RawKpiEvaluatorTarget;
  competitors: RawKpiEvaluatorCompetitor[];
  citations: RawKpiEvaluatorCitations;
  answer_structure: RawKpiEvaluatorAnswerStructure;
  score_inputs: RawKpiEvaluatorScoreInputs;
  notes: string[];
};

type DetectionResult = {
  mentioned: boolean;
  matched_terms: string[];
  first_index: number | null;
};

type EntityDetection = DetectionResult & {
  name: string;
  rank_position: number | null;
};

export type KpiCitationFact = {
  url: string;
  domain: string;
  is_owned_by_target: boolean;
  supports_target: boolean;
  supports_competitor: boolean;
};

export type KpiCompetitorFact = {
  name: string;
  mentioned: true;
  rank_position: number | null;
  sentiment: Sentiment;
  recommendation_strength: RecommendationStrength;
  evidence_text: string | null;
};

export type KpiDeterministicChecks = {
  target_name_present: boolean;
  matched_target_aliases: string[];
  target_domain_in_answer: boolean;
  target_domain_in_citations: boolean;
  numbered_list_detected: boolean;
  target_rank_position: number | null;
  known_competitor_mentions: EntityDetection[];
  citation_count: number;
  owned_citation_count: number;
};

export type NormalizedKpiFacts = {
  schema_version: typeof KPI_SCHEMA_VERSION;
  kpi_schema_version: typeof KPI_SCHEMA_VERSION;
  evaluator_version: typeof EVALUATOR_VERSION;
  target_mentioned: boolean;
  target_mention_type: MentionType;
  target_rank_position: number | null;
  target_sentiment: Sentiment;
  target_confidence: number | null;
  recommendation_strength: RecommendationStrength;
  target_evidence_text: string | null;
  competitor_mentions_count: number;
  competitor_results: KpiCompetitorFact[];
  has_citations: boolean;
  owned_citation_count: number;
  third_party_citation_count: number;
  citation_count: number;
  source_urls: string[];
  citation_results: KpiCitationFact[];
  answer_structure: RawKpiEvaluatorAnswerStructure;
  evidence_richness_score: number;
  actionability_score: number;
  ambiguity_score: number;
  confidence_score: number;
  notes: string[];
  deterministic_checks: KpiDeterministicChecks;
};

export const KPI_EVALUATION_ERROR_CODES = [
  "invalid_input",
  "invalid_evaluator_json",
  "invalid_evaluator_output",
  "evaluator_request_failed",
] as const;

export type KpiEvaluationErrorCode =
  (typeof KPI_EVALUATION_ERROR_CODES)[number];

export type KpiEvaluationErrorDetails = {
  code: KpiEvaluationErrorCode;
  message: string;
  raw_output_text: string | null;
  raw_parsed_output: unknown | null;
};

export type KpiEvaluationSuccess = {
  status: "completed";
  evaluator_version: typeof EVALUATOR_VERSION;
  kpi_schema_version: typeof KPI_SCHEMA_VERSION;
  raw_output_text: string;
  raw_evaluator_output: RawKpiEvaluatorResponse;
  facts: NormalizedKpiFacts;
};

export type KpiEvaluationFailure = {
  status: "failed";
  evaluator_version: typeof EVALUATOR_VERSION;
  kpi_schema_version: typeof KPI_SCHEMA_VERSION;
  raw_output_text: string | null;
  raw_evaluator_output: unknown | null;
  error: KpiEvaluationErrorDetails;
};

export type KpiEvaluationResult =
  | KpiEvaluationSuccess
  | KpiEvaluationFailure;

export type KpiEvaluationTargetInput = Pick<
  ProjectRecord,
  "name" | "aliases" | "website_url"
> & {
  owned_domains?: readonly string[] | null;
};

export type KpiEvaluationCompetitorInput = Pick<
  CompetitorRecord,
  "name" | "aliases" | "website_url"
>;

export type KpiEvaluationCitationInput =
  | string
  | {
      url?: string | null;
      domain?: string | null;
      title?: string | null;
      snippet?: string | null;
    };

export type EvaluateKpiFactsInput = {
  customer_search_prompt: string;
  ai_answer: string;
  project: KpiEvaluationTargetInput;
  competitors?: readonly KpiEvaluationCompetitorInput[];
  citation_data?: readonly KpiEvaluationCitationInput[];
  model?: string | null;
};

export const EVALUATOR_VERSION = "kpi-evaluator-v1";
export const KPI_SCHEMA_VERSION = "kpi_facts_v1";

export const MENTION_TYPES = [
  "not_mentioned",
  "passing_mention",
  "recommended_option",
  "top_recommendation",
] as const;

export const SENTIMENTS = [
  "positive",
  "neutral",
  "negative",
  "mixed",
  "unknown",
] as const;

export const RECOMMENDATION_STRENGTHS = [
  "none",
  "weak",
  "moderate",
  "strong",
] as const;

export type MentionType = (typeof MENTION_TYPES)[number];
export type Sentiment = (typeof SENTIMENTS)[number];
export type RecommendationStrength =
  (typeof RECOMMENDATION_STRENGTHS)[number];

const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";
const KPI_EVALUATOR_TEMPLATE_PATH = path.join(
  process.cwd(),
  "prompts",
  "evaluators",
  "kpi-evaluator-v1.md",
);
const NULLABLE_POSITIVE_INTEGER_SCHEMA = {
  anyOf: [{ type: "integer", minimum: 1 }, { type: "null" }],
} as const;
const KPI_EVALUATOR_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    target: {
      type: "object",
      properties: {
        mentioned: { type: "boolean" },
        mention_type: { type: "string", enum: [...MENTION_TYPES] },
        rank_position: NULLABLE_POSITIVE_INTEGER_SCHEMA,
        sentiment: { type: "string", enum: [...SENTIMENTS] },
        recommendation_strength: {
          type: "string",
          enum: [...RECOMMENDATION_STRENGTHS],
        },
        confidence: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
        evidence_text: { type: "string" },
      },
      required: [
        "mentioned",
        "mention_type",
        "rank_position",
        "sentiment",
        "recommendation_strength",
        "confidence",
        "evidence_text",
      ],
      additionalProperties: false,
    },
    competitors: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          mentioned: { type: "boolean" },
          rank_position: NULLABLE_POSITIVE_INTEGER_SCHEMA,
          sentiment: { type: "string", enum: [...SENTIMENTS] },
          recommendation_strength: {
            type: "string",
            enum: [...RECOMMENDATION_STRENGTHS],
          },
          evidence_text: { type: "string" },
        },
        required: [
          "name",
          "mentioned",
          "rank_position",
          "sentiment",
          "recommendation_strength",
          "evidence_text",
        ],
        additionalProperties: false,
      },
    },
    citations: {
      type: "object",
      properties: {
        has_citations: { type: "boolean" },
        citation_count: { type: "integer", minimum: 0 },
        owned_citation_count: { type: "integer", minimum: 0 },
        third_party_citation_count: { type: "integer", minimum: 0 },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              url: { type: "string" },
              domain: { type: "string" },
              is_owned_by_target: { type: "boolean" },
              supports_target: { type: "boolean" },
              supports_competitor: { type: "boolean" },
            },
            required: [
              "url",
              "domain",
              "is_owned_by_target",
              "supports_target",
              "supports_competitor",
            ],
            additionalProperties: false,
          },
        },
      },
      required: [
        "has_citations",
        "citation_count",
        "owned_citation_count",
        "third_party_citation_count",
        "items",
      ],
      additionalProperties: false,
    },
    answer_structure: {
      type: "object",
      properties: {
        is_ranked_list: { type: "boolean" },
        has_clear_recommendations: { type: "boolean" },
        has_comparison: { type: "boolean" },
        has_local_context: { type: "boolean" },
        has_price_context: { type: "boolean" },
        has_review_or_trust_context: { type: "boolean" },
      },
      required: [
        "is_ranked_list",
        "has_clear_recommendations",
        "has_comparison",
        "has_local_context",
        "has_price_context",
        "has_review_or_trust_context",
      ],
      additionalProperties: false,
    },
    score_inputs: {
      type: "object",
      properties: {
        evidence_richness_score: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
        actionability_score: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
        ambiguity_score: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
        confidence_score: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
      },
      required: [
        "evidence_richness_score",
        "actionability_score",
        "ambiguity_score",
        "confidence_score",
      ],
      additionalProperties: false,
    },
    notes: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: [
    "target",
    "competitors",
    "citations",
    "answer_structure",
    "score_inputs",
    "notes",
  ],
  additionalProperties: false,
} as const satisfies JsonSchemaObject;

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length ? normalized : null;
}

function normalizeRequiredString(value: unknown, label: string) {
  const normalized = normalizeOptionalString(value);

  if (!normalized) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeRequiredTextBlock(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.replace(/\r\n/g, "\n").trim();

  if (!normalized) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeStringArray(value: readonly string[] | undefined | null) {
  return Array.from(
    new Set(
      (value ?? [])
        .map((item) => normalizeOptionalString(item))
        .filter((item): item is string => Boolean(item)),
    ),
  );
}

function normalizeComparableText(value: string | null | undefined) {
  return normalizeOptionalString(value)?.toLowerCase() ?? "";
}

function normalizeModelName(value: string | null | undefined) {
  const normalized = normalizeOptionalString(value);
  const configuredEvaluatorModel = normalizeOptionalString(
    process.env.OPENAI_KPI_EVALUATOR_MODEL,
  );
  const configuredDefaultModel = normalizeOptionalString(
    process.env.OPENAI_DEFAULT_MODEL,
  );

  return normalized ?? configuredEvaluatorModel ?? configuredDefaultModel ?? DEFAULT_OPENAI_MODEL;
}

function extractDomain(value: string | null | undefined) {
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
      return parsed.hostname.replace(/^www\./i, "").toLowerCase();
    } catch {
      continue;
    }
  }

  return null;
}

function normalizeUrl(value: string | null | undefined) {
  const normalized = normalizeOptionalString(value);

  if (!normalized) {
    return null;
  }

  try {
    const parsed = new URL(normalized);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeCitationContextItem(
  value: KpiEvaluationCitationInput,
): ResolvedCitationContextItem {
  if (typeof value === "string") {
    const url = normalizeUrl(value);

    return {
      url,
      domain: extractDomain(url ?? value),
      title: url ? null : normalizeOptionalString(value),
      snippet: null,
    };
  }

  const url = normalizeUrl(value.url ?? null);

  return {
    url,
    domain: extractDomain(url ?? value.domain ?? null),
    title: normalizeOptionalString(value.title ?? null),
    snippet: normalizeOptionalString(value.snippet ?? null),
  };
}

function resolveEvaluationInput(
  value: EvaluateKpiFactsInput,
): ResolvedKpiEvaluationInput {
  const customerSearchPrompt = normalizeRequiredTextBlock(
    value.customer_search_prompt,
    "customer_search_prompt",
  );
  const aiAnswer = normalizeRequiredTextBlock(value.ai_answer, "ai_answer");
  const projectName = normalizeRequiredString(value.project.name, "project.name");
  const projectAliases = normalizeStringArray(value.project.aliases);
  const targetDomain = extractDomain(value.project.website_url);
  const ownedDomains = Array.from(
    new Set(
      [targetDomain, ...(value.project.owned_domains ?? [])]
        .map((item) => extractDomain(item ?? null))
        .filter((item): item is string => Boolean(item)),
    ),
  );

  return {
    customerSearchPrompt,
    aiAnswer,
    project: {
      name: projectName,
      aliases: projectAliases,
      targetDomain,
      ownedDomains,
    },
    competitors: (value.competitors ?? []).map((competitor, index) => ({
      name: normalizeRequiredString(
        competitor.name,
        `competitors[${index}].name`,
      ),
      aliases: normalizeStringArray(competitor.aliases),
      domain: extractDomain(competitor.website_url),
    })),
    citationData: (value.citation_data ?? []).map(normalizeCitationContextItem),
    model: normalizeModelName(value.model),
  };
}

function formatTemplateList(values: readonly string[]) {
  return values.length ? JSON.stringify(values) : "[]";
}

function fillTemplate(template: string, replacements: Record<string, string>) {
  const rendered = template.replace(/{{([a-z0-9_]+)}}/gi, (_, rawKey: string) => {
    const key = rawKey.trim();

    if (!Object.prototype.hasOwnProperty.call(replacements, key)) {
      throw new Error(
        `KPI evaluator template placeholder {{${key}}} is missing a runtime value.`,
      );
    }

    return replacements[key];
  });

  const unresolvedPlaceholder = rendered.match(/{{([a-z0-9_]+)}}/i)?.[0];

  if (unresolvedPlaceholder) {
    throw new Error(
      `KPI evaluator template contains an unresolved placeholder: ${unresolvedPlaceholder}.`,
    );
  }

  return rendered;
}

function formatCompetitorList(competitors: ResolvedCompetitorInput[]) {
  if (!competitors.length) {
    return "None provided.";
  }

  return competitors
    .map(
      (competitor, index) =>
        `${index + 1}. Name: ${competitor.name}\n   Aliases: ${competitor.aliases.length ? competitor.aliases.join(", ") : "None"}\n   Website/domain: ${competitor.domain ?? "Not provided"}`,
    )
    .join("\n");
}

function formatCitationData(citationData: ResolvedCitationContextItem[]) {
  if (!citationData.length) {
    return "None provided.";
  }

  return JSON.stringify(citationData, null, 2);
}

function defaultLoadTemplate() {
  try {
    return readFileSync(KPI_EVALUATOR_TEMPLATE_PATH, "utf8");
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown template read error.";

    throw new Error(
      `Could not read KPI evaluator template ${KPI_EVALUATOR_TEMPLATE_PATH}: ${message}`,
    );
  }
}

function parseObject(value: unknown, label: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value as Record<string, unknown>;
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
  options: { min: number; max: number },
) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }

  if (value < options.min || value > options.max) {
    throw new Error(
      `${label} must be between ${options.min} and ${options.max}.`,
    );
  }

  return value;
}

function parseLiteral<TValue extends string>(
  value: unknown,
  label: string,
  allowed: readonly TValue[],
) {
  const normalized = normalizeRequiredString(value, label) as TValue;

  if (!allowed.includes(normalized)) {
    throw new Error(`${label} must be one of: ${allowed.join(", ")}.`);
  }

  return normalized;
}

function parseEvidenceText(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }

  return normalizeOptionalString(value);
}

function parseRawTarget(value: unknown): RawKpiEvaluatorTarget {
  const target = parseObject(value, "KPI evaluator output.target");

  return {
    mentioned: parseBoolean(
      target.mentioned,
      "KPI evaluator output.target.mentioned",
    ),
    mention_type: parseLiteral(
      target.mention_type,
      "KPI evaluator output.target.mention_type",
      MENTION_TYPES,
    ),
    rank_position: parsePositiveIntegerOrNull(
      target.rank_position,
      "KPI evaluator output.target.rank_position",
    ),
    sentiment: parseLiteral(
      target.sentiment,
      "KPI evaluator output.target.sentiment",
      SENTIMENTS,
    ),
    recommendation_strength: parseLiteral(
      target.recommendation_strength,
      "KPI evaluator output.target.recommendation_strength",
      RECOMMENDATION_STRENGTHS,
    ),
    confidence: parseNumberInRange(
      target.confidence,
      "KPI evaluator output.target.confidence",
      { min: 0, max: 1 },
    ),
    evidence_text: parseEvidenceText(
      target.evidence_text,
      "KPI evaluator output.target.evidence_text",
    ),
  };
}

function parseRawCompetitor(
  value: unknown,
  index: number,
): RawKpiEvaluatorCompetitor {
  const competitor = parseObject(
    value,
    `KPI evaluator output.competitors[${index}]`,
  );

  return {
    name: normalizeRequiredString(
      competitor.name,
      `KPI evaluator output.competitors[${index}].name`,
    ),
    mentioned: parseBoolean(
      competitor.mentioned,
      `KPI evaluator output.competitors[${index}].mentioned`,
    ),
    rank_position: parsePositiveIntegerOrNull(
      competitor.rank_position,
      `KPI evaluator output.competitors[${index}].rank_position`,
    ),
    sentiment: parseLiteral(
      competitor.sentiment,
      `KPI evaluator output.competitors[${index}].sentiment`,
      SENTIMENTS,
    ),
    recommendation_strength: parseLiteral(
      competitor.recommendation_strength,
      `KPI evaluator output.competitors[${index}].recommendation_strength`,
      RECOMMENDATION_STRENGTHS,
    ),
    evidence_text: parseEvidenceText(
      competitor.evidence_text,
      `KPI evaluator output.competitors[${index}].evidence_text`,
    ),
  };
}

function parseRawCitationItem(
  value: unknown,
  index: number,
): RawKpiEvaluatorCitationItem {
  const citation = parseObject(
    value,
    `KPI evaluator output.citations.items[${index}]`,
  );
  const url = normalizeUrl(
    normalizeRequiredString(
      citation.url,
      `KPI evaluator output.citations.items[${index}].url`,
    ),
  );

  if (!url) {
    throw new Error(
      `KPI evaluator output.citations.items[${index}].url must be a valid http or https URL.`,
    );
  }

  return {
    url,
    domain:
      extractDomain(
        normalizeRequiredString(
          citation.domain,
          `KPI evaluator output.citations.items[${index}].domain`,
        ),
      ) ?? extractDomain(url) ?? "",
    is_owned_by_target: parseBoolean(
      citation.is_owned_by_target,
      `KPI evaluator output.citations.items[${index}].is_owned_by_target`,
    ),
    supports_target: parseBoolean(
      citation.supports_target,
      `KPI evaluator output.citations.items[${index}].supports_target`,
    ),
    supports_competitor: parseBoolean(
      citation.supports_competitor,
      `KPI evaluator output.citations.items[${index}].supports_competitor`,
    ),
  };
}

function parseRawCitations(value: unknown): RawKpiEvaluatorCitations {
  const citations = parseObject(value, "KPI evaluator output.citations");

  if (!Array.isArray(citations.items)) {
    throw new Error("KPI evaluator output.citations.items must be an array.");
  }

  return {
    has_citations: parseBoolean(
      citations.has_citations,
      "KPI evaluator output.citations.has_citations",
    ),
    citation_count: parseNonNegativeInteger(
      citations.citation_count,
      "KPI evaluator output.citations.citation_count",
    ),
    owned_citation_count: parseNonNegativeInteger(
      citations.owned_citation_count,
      "KPI evaluator output.citations.owned_citation_count",
    ),
    third_party_citation_count: parseNonNegativeInteger(
      citations.third_party_citation_count,
      "KPI evaluator output.citations.third_party_citation_count",
    ),
    items: citations.items.map((item, index) => parseRawCitationItem(item, index)),
  };
}

function parseRawAnswerStructure(value: unknown): RawKpiEvaluatorAnswerStructure {
  const structure = parseObject(value, "KPI evaluator output.answer_structure");

  return {
    is_ranked_list: parseBoolean(
      structure.is_ranked_list,
      "KPI evaluator output.answer_structure.is_ranked_list",
    ),
    has_clear_recommendations: parseBoolean(
      structure.has_clear_recommendations,
      "KPI evaluator output.answer_structure.has_clear_recommendations",
    ),
    has_comparison: parseBoolean(
      structure.has_comparison,
      "KPI evaluator output.answer_structure.has_comparison",
    ),
    has_local_context: parseBoolean(
      structure.has_local_context,
      "KPI evaluator output.answer_structure.has_local_context",
    ),
    has_price_context: parseBoolean(
      structure.has_price_context,
      "KPI evaluator output.answer_structure.has_price_context",
    ),
    has_review_or_trust_context: parseBoolean(
      structure.has_review_or_trust_context,
      "KPI evaluator output.answer_structure.has_review_or_trust_context",
    ),
  };
}

function parseRawScoreInputs(value: unknown): RawKpiEvaluatorScoreInputs {
  const inputs = parseObject(value, "KPI evaluator output.score_inputs");

  return {
    evidence_richness_score: parseNumberInRange(
      inputs.evidence_richness_score,
      "KPI evaluator output.score_inputs.evidence_richness_score",
      { min: 0, max: 1 },
    ),
    actionability_score: parseNumberInRange(
      inputs.actionability_score,
      "KPI evaluator output.score_inputs.actionability_score",
      { min: 0, max: 1 },
    ),
    ambiguity_score: parseNumberInRange(
      inputs.ambiguity_score,
      "KPI evaluator output.score_inputs.ambiguity_score",
      { min: 0, max: 1 },
    ),
    confidence_score: parseNumberInRange(
      inputs.confidence_score,
      "KPI evaluator output.score_inputs.confidence_score",
      { min: 0, max: 1 },
    ),
  };
}

export function parseKpiEvaluatorResponse(value: unknown): RawKpiEvaluatorResponse {
  const output = parseObject(value, "KPI evaluator output");

  if (!Array.isArray(output.competitors)) {
    throw new Error("KPI evaluator output.competitors must be an array.");
  }

  if (!Array.isArray(output.notes)) {
    throw new Error("KPI evaluator output.notes must be an array.");
  }

  return {
    target: parseRawTarget(output.target),
    competitors: output.competitors.map((item, index) =>
      parseRawCompetitor(item, index),
    ),
    citations: parseRawCitations(output.citations),
    answer_structure: parseRawAnswerStructure(output.answer_structure),
    score_inputs: parseRawScoreInputs(output.score_inputs),
    notes: output.notes.map((item, index) =>
      normalizeRequiredString(item, `KPI evaluator output.notes[${index}]`),
    ),
  };
}

export function parseKpiEvaluatorResponseText(rawOutputText: string) {
  try {
    return parseKpiEvaluatorResponse(JSON.parse(rawOutputText));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error("KPI evaluator returned invalid JSON.");
    }

    throw error;
  }
}

export function validateKpiEvaluatorResponse(value: unknown) {
  try {
    parseKpiEvaluatorResponse(value);
    return true;
  } catch {
    return false;
  }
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

function detectTextPresence(text: string, terms: readonly string[]) {
  const comparableText = normalizeComparableText(text);
  const matchedTerms: string[] = [];
  let firstIndex: number | null = null;

  for (const term of Array.from(new Set(terms.map((value) => normalizeOptionalString(value)).filter((value): value is string => Boolean(value))))) {
    const pattern = buildExactTermPattern(term);
    const match = pattern?.exec(comparableText);

    if (!match) {
      continue;
    }

    matchedTerms.push(term);
    firstIndex =
      firstIndex === null || match.index < firstIndex ? match.index : firstIndex;
  }

  return {
    mentioned: matchedTerms.length > 0,
    matched_terms: matchedTerms,
    first_index: firstIndex,
  } satisfies DetectionResult;
}

function detectNumberedList(answer: string) {
  return answer
    .split(/\r?\n/)
    .some((line) => /^\s*\d{1,2}[.)]\s+/.test(line));
}

function detectNumberedRankForTerms(answer: string, terms: readonly string[]) {
  for (const line of answer.split(/\r?\n/)) {
    const rankMatch = line.match(/^\s*(\d{1,2})[.)]\s+/);

    if (!rankMatch) {
      continue;
    }

    if (detectTextPresence(line, terms).mentioned) {
      return Number(rankMatch[1]);
    }
  }

  return null;
}

function buildAppearanceRankMap(
  detections: Array<{ key: string; first_index: number | null }>,
) {
  const rankByKey = new Map<string, number>();

  detections
    .filter(
      (detection): detection is { key: string; first_index: number } =>
        typeof detection.first_index === "number",
    )
    .sort((left, right) => left.first_index - right.first_index)
    .forEach((detection, index) => {
      rankByKey.set(detection.key, index + 1);
    });

  return rankByKey;
}

function resolveRankPosition(
  rawRankPosition: number | null,
  numberedRankPosition: number | null | undefined,
  appearanceRankPosition: number | null | undefined,
) {
  if (typeof numberedRankPosition === "number" && numberedRankPosition > 0) {
    return numberedRankPosition;
  }

  if (typeof rawRankPosition === "number" && rawRankPosition > 0) {
    return rawRankPosition;
  }

  if (typeof appearanceRankPosition === "number" && appearanceRankPosition > 0) {
    return appearanceRankPosition;
  }

  return null;
}

function extractUrlsFromAnswer(answer: string) {
  const matches =
    answer.match(/https?:\/\/[^\s<>"')\]}]+/gi)?.map((url) => normalizeUrl(url)) ??
    [];

  return Array.from(
    new Set(matches.filter((url): url is string => Boolean(url))),
  );
}

function buildCitationFacts(
  input: ResolvedKpiEvaluationInput,
  rawOutput: RawKpiEvaluatorResponse,
) {
  const llmCitationByUrl = new Map(
    rawOutput.citations.items.map((item) => [item.url, item]),
  );
  const ownedDomains = new Set(input.project.ownedDomains);
  const normalizedCitationUrls = Array.from(
    new Set([
      ...input.citationData
        .map((item) => item.url)
        .filter((url): url is string => Boolean(url)),
      ...extractUrlsFromAnswer(input.aiAnswer),
    ]),
  );
  const citationResults = normalizedCitationUrls.map((url) => {
    const domain = extractDomain(url) ?? "";
    const llmCitation = llmCitationByUrl.get(url);
    const isOwnedByTarget = ownedDomains.has(domain);

    return {
      url,
      domain,
      is_owned_by_target: isOwnedByTarget,
      supports_target: llmCitation?.supports_target ?? false,
      supports_competitor: llmCitation?.supports_competitor ?? false,
    } satisfies KpiCitationFact;
  });
  const ownedCitationCount = citationResults.filter(
    (item) => item.is_owned_by_target,
  ).length;

  return {
    citation_results: citationResults,
    citation_count: citationResults.length,
    owned_citation_count: ownedCitationCount,
    third_party_citation_count: citationResults.length - ownedCitationCount,
    source_urls: citationResults.map((item) => item.url),
    target_domain_in_citations:
      ownedCitationCount > 0 ||
      citationResults.some((item) => ownedDomains.has(item.domain)),
  };
}

function normalizeCompetitorLookup(competitors: ResolvedCompetitorInput[]) {
  const lookup = new Map<string, string>();

  for (const competitor of competitors) {
    for (const key of [
      competitor.name,
      ...competitor.aliases,
      competitor.domain,
    ].map((item) => normalizeComparableText(item ?? null))) {
      if (key) {
        lookup.set(key, competitor.name);
      }
    }
  }

  return lookup;
}

function buildRawCompetitorMap(
  rawOutput: RawKpiEvaluatorResponse,
  competitorLookup: Map<string, string>,
) {
  const rawByCanonicalName = new Map<string, RawKpiEvaluatorCompetitor>();

  for (const competitor of rawOutput.competitors) {
    const canonicalName =
      competitorLookup.get(normalizeComparableText(competitor.name)) ??
      normalizeOptionalString(competitor.name);

    if (!canonicalName) {
      continue;
    }

    const existing = rawByCanonicalName.get(canonicalName);

    if (!existing) {
      rawByCanonicalName.set(canonicalName, competitor);
      continue;
    }

    if (
      competitor.mentioned &&
      (!existing.mentioned ||
        (competitor.rank_position ?? Number.MAX_SAFE_INTEGER) <
          (existing.rank_position ?? Number.MAX_SAFE_INTEGER))
    ) {
      rawByCanonicalName.set(canonicalName, competitor);
    }
  }

  return rawByCanonicalName;
}

function buildNormalizationNotes(
  rawOutput: RawKpiEvaluatorResponse,
  facts: {
    targetMentioned: boolean;
    targetRankPosition: number | null;
    citationCount: number;
    ownedCitationCount: number;
    isRankedList: boolean;
  },
) {
  const notes = [...rawOutput.notes];

  if (rawOutput.target.mentioned !== facts.targetMentioned) {
    notes.push("Deterministic target-presence checks corrected target_mentioned.");
  }

  if (rawOutput.target.rank_position !== facts.targetRankPosition) {
    notes.push("Deterministic rank checks adjusted the target rank position.");
  }

  if (rawOutput.citations.citation_count !== facts.citationCount) {
    notes.push("Deterministic citation counting replaced evaluator citation_count.");
  }

  if (rawOutput.citations.owned_citation_count !== facts.ownedCitationCount) {
    notes.push(
      "Deterministic domain ownership checks replaced evaluator owned_citation_count.",
    );
  }

  if (rawOutput.answer_structure.is_ranked_list !== facts.isRankedList) {
    notes.push("Deterministic numbered-list detection adjusted is_ranked_list.");
  }

  return Array.from(
    new Set(notes.map((note) => normalizeOptionalString(note)).filter((note): note is string => Boolean(note))),
  );
}

function normalizeMentionType(
  rawTarget: RawKpiEvaluatorTarget,
  targetMentioned: boolean,
  targetRankPosition: number | null,
) {
  if (!targetMentioned) {
    return "not_mentioned" as const;
  }

  if (rawTarget.mention_type === "not_mentioned") {
    return rawTarget.recommendation_strength === "none"
      ? ("passing_mention" as const)
      : ("recommended_option" as const);
  }

  if (
    rawTarget.mention_type === "top_recommendation" &&
    targetRankPosition !== 1
  ) {
    return "recommended_option" as const;
  }

  return rawTarget.mention_type;
}

function normalizeFacts(
  input: ResolvedKpiEvaluationInput,
  rawOutput: RawKpiEvaluatorResponse,
): NormalizedKpiFacts {
  const targetTerms = [
    input.project.name,
    ...input.project.aliases,
    input.project.targetDomain,
  ].filter((term): term is string => Boolean(term));
  const targetNameDetection = detectTextPresence(input.aiAnswer, [input.project.name]);
  const targetAliasDetection = detectTextPresence(
    input.aiAnswer,
    input.project.aliases,
  );
  const targetDomainInAnswer = Boolean(
    input.project.targetDomain &&
      detectTextPresence(input.aiAnswer, [input.project.targetDomain]).mentioned,
  );
  const competitorLookup = normalizeCompetitorLookup(input.competitors);
  const rawCompetitorMap = buildRawCompetitorMap(rawOutput, competitorLookup);
  const entityDefinitions = [
    {
      key: "target",
      terms: targetTerms,
    },
    ...input.competitors.map((competitor) => ({
      key: competitor.name,
      terms: [
        competitor.name,
        ...competitor.aliases,
        competitor.domain,
      ].filter((term): term is string => Boolean(term)),
    })),
  ];
  const appearanceDetections = entityDefinitions.map((entity) => ({
    key: entity.key,
    first_index: detectTextPresence(input.aiAnswer, entity.terms).first_index,
  }));
  const appearanceRankMap = buildAppearanceRankMap(appearanceDetections);
  const targetMentionDetection = detectTextPresence(input.aiAnswer, targetTerms);
  const targetMentioned = targetMentionDetection.mentioned;
  const targetRankPosition = targetMentioned
    ? resolveRankPosition(
        rawOutput.target.rank_position,
        detectNumberedRankForTerms(input.aiAnswer, targetTerms),
        appearanceRankMap.get("target"),
      )
    : null;
  const citationFacts = buildCitationFacts(input, rawOutput);
  const knownCompetitorMentions = input.competitors
    .map((competitor) => {
      const terms = [
        competitor.name,
        ...competitor.aliases,
        competitor.domain,
      ].filter((term): term is string => Boolean(term));
      const detection = detectTextPresence(input.aiAnswer, terms);

      return {
        name: competitor.name,
        mentioned: detection.mentioned,
        matched_terms: detection.matched_terms,
        first_index: detection.first_index,
        rank_position: detection.mentioned
          ? resolveRankPosition(
              rawCompetitorMap.get(competitor.name)?.rank_position ?? null,
              detectNumberedRankForTerms(input.aiAnswer, terms),
              appearanceRankMap.get(competitor.name),
            )
          : null,
      } satisfies EntityDetection;
    })
    .filter((competitor) => competitor.mentioned);
  const competitorResults = knownCompetitorMentions
    .map((competitor) => {
      const rawCompetitor = rawCompetitorMap.get(competitor.name);

      return {
        name: competitor.name,
        mentioned: true as const,
        rank_position: competitor.rank_position,
        sentiment: rawCompetitor?.sentiment ?? "unknown",
        recommendation_strength:
          rawCompetitor?.recommendation_strength ?? "none",
        evidence_text: rawCompetitor?.evidence_text ?? null,
      } satisfies KpiCompetitorFact;
    })
    .sort((left, right) => {
      const leftRank = left.rank_position ?? Number.MAX_SAFE_INTEGER;
      const rightRank = right.rank_position ?? Number.MAX_SAFE_INTEGER;

      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }

      return left.name.localeCompare(right.name);
    });
  const targetMentionType = normalizeMentionType(
    rawOutput.target,
    targetMentioned,
    targetRankPosition,
  );
  const isRankedList =
    detectNumberedList(input.aiAnswer) || rawOutput.answer_structure.is_ranked_list;
  const notes = buildNormalizationNotes(rawOutput, {
    targetMentioned,
    targetRankPosition,
    citationCount: citationFacts.citation_count,
    ownedCitationCount: citationFacts.owned_citation_count,
    isRankedList,
  });

  return {
    schema_version: KPI_SCHEMA_VERSION,
    kpi_schema_version: KPI_SCHEMA_VERSION,
    evaluator_version: EVALUATOR_VERSION,
    target_mentioned: targetMentioned,
    target_mention_type: targetMentionType,
    target_rank_position: targetRankPosition,
    target_sentiment: targetMentioned ? rawOutput.target.sentiment : "unknown",
    target_confidence: targetMentioned ? rawOutput.target.confidence : null,
    recommendation_strength: targetMentioned
      ? rawOutput.target.recommendation_strength
      : "none",
    target_evidence_text: targetMentioned ? rawOutput.target.evidence_text : null,
    competitor_mentions_count: competitorResults.length,
    competitor_results: competitorResults,
    has_citations: citationFacts.citation_count > 0,
    owned_citation_count: citationFacts.owned_citation_count,
    third_party_citation_count: citationFacts.third_party_citation_count,
    citation_count: citationFacts.citation_count,
    source_urls: citationFacts.source_urls,
    citation_results: citationFacts.citation_results,
    answer_structure: {
      ...rawOutput.answer_structure,
      is_ranked_list: isRankedList,
      has_clear_recommendations:
        rawOutput.answer_structure.has_clear_recommendations ||
        targetMentionType === "recommended_option" ||
        targetMentionType === "top_recommendation" ||
        competitorResults.some(
          (competitor) => competitor.recommendation_strength !== "none",
        ),
      has_comparison:
        rawOutput.answer_structure.has_comparison ||
        competitorResults.length > 0,
    },
    evidence_richness_score: rawOutput.score_inputs.evidence_richness_score,
    actionability_score: rawOutput.score_inputs.actionability_score,
    ambiguity_score: rawOutput.score_inputs.ambiguity_score,
    confidence_score: rawOutput.score_inputs.confidence_score,
    notes,
    deterministic_checks: {
      target_name_present: targetNameDetection.mentioned,
      matched_target_aliases: targetAliasDetection.matched_terms,
      target_domain_in_answer: targetDomainInAnswer,
      target_domain_in_citations: citationFacts.target_domain_in_citations,
      numbered_list_detected: detectNumberedList(input.aiAnswer),
      target_rank_position: targetRankPosition,
      known_competitor_mentions: knownCompetitorMentions,
      citation_count: citationFacts.citation_count,
      owned_citation_count: citationFacts.owned_citation_count,
    },
  };
}

function buildFailureResult(
  code: KpiEvaluationErrorCode,
  message: string,
  rawOutputText: string | null,
  rawParsedOutput: unknown | null,
): KpiEvaluationFailure {
  return {
    status: "failed",
    evaluator_version: EVALUATOR_VERSION,
    kpi_schema_version: KPI_SCHEMA_VERSION,
    raw_output_text: rawOutputText,
    raw_evaluator_output: rawParsedOutput,
    error: {
      code,
      message,
      raw_output_text: rawOutputText,
      raw_parsed_output: rawParsedOutput,
    },
  };
}

function classifyRequestFailure(error: unknown) {
  const message =
    error instanceof Error ? error.message : "KPI evaluation request failed.";

  if (/must be a non-empty string|must be an object/i.test(message)) {
    return {
      code: "invalid_input" as const,
      message,
    };
  }

  if (/invalid json|malformed json/i.test(message)) {
    return {
      code: "invalid_evaluator_json" as const,
      message,
    };
  }

  return {
    code: "evaluator_request_failed" as const,
    message,
  };
}

export function loadKpiEvaluatorTemplate() {
  return defaultLoadTemplate();
}

export function buildKpiEvaluationRequestPayload(
  value: EvaluateKpiFactsInput,
  template = defaultLoadTemplate(),
): StructuredResponseRequest {
  const input = resolveEvaluationInput(value);
  const systemPrompt = fillTemplate(template, {
    customer_search_prompt: input.customerSearchPrompt,
    target_name: input.project.name,
    target_aliases: formatTemplateList(input.project.aliases),
    target_domain: input.project.targetDomain ?? "Not provided",
    owned_domains: formatTemplateList(input.project.ownedDomains),
    competitor_list: formatCompetitorList(input.competitors),
    ai_answer: input.aiAnswer,
    citation_data: formatCitationData(input.citationData),
  });

  return {
    model: input.model,
    systemPrompt,
    userPrompt:
      "Return only JSON that matches the requested KPI evaluator schema. Do not include prose.",
    schemaName: "kpi_evaluator_output",
    schema: KPI_EVALUATOR_RESPONSE_SCHEMA,
  };
}

export function createKpiEvaluationEngine(
  dependencies: Partial<KpiEvaluationEngineDependencies> = {},
) {
  const loadTemplate = dependencies.loadTemplate ?? defaultLoadTemplate;

  async function evaluateAnswer(
    value: EvaluateKpiFactsInput,
  ): Promise<KpiEvaluationResult> {
    let input: ResolvedKpiEvaluationInput;

    try {
      input = resolveEvaluationInput(value);
    } catch (error) {
      const { code, message } = classifyRequestFailure(error);
      return buildFailureResult(code, message, null, null);
    }

    const requestStructuredResponse =
      dependencies.requestStructuredResponse ??
      (await import("./openai-client.ts")).requestStructuredResponse;

    try {
      const template = loadTemplate();
      const request = buildKpiEvaluationRequestPayload(
        {
          customer_search_prompt: input.customerSearchPrompt,
          ai_answer: input.aiAnswer,
          project: {
            name: input.project.name,
            aliases: input.project.aliases,
            website_url: input.project.targetDomain,
            owned_domains: input.project.ownedDomains,
          },
          competitors: input.competitors.map((competitor) => ({
            name: competitor.name,
            aliases: competitor.aliases,
            website_url: competitor.domain,
          })),
          citation_data: input.citationData,
          model: input.model,
        },
        template,
      );
      const { rawOutputText, parsedOutput } =
        await requestStructuredResponse<unknown>(request);

      try {
        const rawEvaluatorOutput = parseKpiEvaluatorResponse(parsedOutput);

        return {
          status: "completed",
          evaluator_version: EVALUATOR_VERSION,
          kpi_schema_version: KPI_SCHEMA_VERSION,
          raw_output_text: rawOutputText,
          raw_evaluator_output: rawEvaluatorOutput,
          facts: normalizeFacts(input, rawEvaluatorOutput),
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "KPI evaluator output failed validation.";

        return buildFailureResult(
          "invalid_evaluator_output",
          message,
          rawOutputText,
          parsedOutput ?? null,
        );
      }
    } catch (error) {
      const { code, message } = classifyRequestFailure(error);
      return buildFailureResult(code, message, null, null);
    }
  }

  return {
    evaluateAnswer,
  };
}

export async function evaluateKpiFacts(
  value: EvaluateKpiFactsInput,
  dependencies: Partial<KpiEvaluationEngineDependencies> = {},
) {
  return createKpiEvaluationEngine(dependencies).evaluateAnswer(value);
}
