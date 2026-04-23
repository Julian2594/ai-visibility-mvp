import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";
import {
  CLIENT_REPORT_METHODOLOGY_NOTE,
  CLIENT_REPORT_SECTION_TITLES,
  getGrowthOpportunityCopy,
  getOrderedPromptBucketLabels,
  getPromptBucketLabel,
  getRecommendationStrengthLabel,
} from "@/lib/reporting-taxonomy";
import { PROMPT_BUCKETS, type PromptBucket } from "@/lib/prompt-v3-domain";

export type TopCitedSource = {
  url: string;
  citation_count: number;
};

export type ProjectSnapshotProject = Pick<
  ProjectRecord,
  | "id"
  | "target_type"
  | "name"
  | "website_url"
  | "category"
  | "market"
  | "country"
  | "description"
  | "aliases"
  | "created_at"
  | "updated_at"
>;

export type ProjectSnapshotCompetitor = Pick<
  CompetitorRecord,
  "id" | "name" | "website_url" | "aliases" | "created_at" | "updated_at"
>;

export type ProjectSnapshot = {
  project: ProjectSnapshotProject;
  competitors: ProjectSnapshotCompetitor[];
};

export type AnalysisRunV3AiVisibilityScore = {
  score: number | null;
  eligible_prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
  excluded_prompt_count: number;
};

export type AnalysisRunV3SearchIntentBreakdownEntry = {
  prompt_bucket: PromptBucket;
  average_target_visibility_score: number | null;
  prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
};

export type AnalysisRunV3CompetitorComparisonEntry = {
  competitor_name: string;
  prompt_count: number;
  mention_rate: number;
  average_rank: number | null;
  outrank_rate: number;
  top_3_rate: number;
  recommendation_rate: number;
};

export type AnalysisRunV3RecommendationQuality = {
  prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
  mention_rate: number;
  recommendation_rate: number;
  top_3_rate: number;
  top_recommendation_rate: number;
  passing_mention_rate: number;
};

export type AnalysisRunV3CitationEvidenceStrength = {
  prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
  owned_citation_rate: number;
  third_party_citation_rate: number;
  total_citation_rate: number;
  average_evidence_richness_score: number | null;
};

export type AnalysisRunV3GrowthOpportunity = {
  type: string;
  priority: "high" | "medium";
  title: string;
  summary: string;
  prompt_bucket: PromptBucket | null;
  competitor_name: string | null;
  prompt_ids: string[];
  metrics: Record<string, number | string | null>;
};

export type AnalysisRunV3ScoreBreakdown = {
  scoring_version: string;
  ai_visibility_score: AnalysisRunV3AiVisibilityScore;
  search_intent_breakdown: AnalysisRunV3SearchIntentBreakdownEntry[];
  competitor_comparison: {
    prompt_count: number;
    scored_prompt_count: number;
    failed_prompt_count: number;
    competitors: AnalysisRunV3CompetitorComparisonEntry[];
  };
  recommendation_quality: AnalysisRunV3RecommendationQuality;
  citation_evidence_strength: AnalysisRunV3CitationEvidenceStrength;
  growth_opportunities: AnalysisRunV3GrowthOpportunity[];
  score_scope: string;
};

export type AnalysisRunSummary = {
  mode: string;
  rule_version: string;
  prompt_count: number;
  completed_count: number;
  failed_count: number;
  mention_rate: number;
  average_rank: number | null;
  citation_rate: number;
  competitor_share: number;
  visibility_score: number;
  top_cited_sources: TopCitedSource[];
  v3_score_breakdown?: AnalysisRunV3ScoreBreakdown | null;
};

export type ProjectMetricSearchIntentEntry = {
  intent_key: PromptBucket;
  visibility_score: number | null;
  prompt_count: number;
  core_prompt_count: number;
  supporting_prompt_count: number;
  mention_rate: number | null;
  average_rank: number | null;
  citation_rate: number | null;
  competitor_share: number | null;
};

export type ProjectMetricTopCompetitor = {
  competitor_name: string;
  mention_count: number;
  is_tracked: boolean | null;
};

export type ProjectMetricCompetitorComparison = {
  tracked_competitor_count: number;
  average_competitor_mentions: number | null;
  prompts_with_competitors_rate: number | null;
  top_competitors: ProjectMetricTopCompetitor[];
};

export type ProjectMetricRecommendationQuality = {
  prompt_count: number;
  recommendation_signal_count: number;
  recommendation_signal_rate: number | null;
  average_actionability_score: number | null;
  average_confidence_score: number | null;
  recommendation_strength_breakdown: Record<string, number>;
  target_sentiment_breakdown: Record<string, number>;
};

export type ProjectMetricCitationEvidenceStrength = {
  prompt_count: number;
  citation_rate: number | null;
  average_citation_count: number | null;
  average_owned_citation_count: number | null;
  average_third_party_citation_count: number | null;
  average_evidence_richness_score: number | null;
  prompts_with_owned_citations_rate: number | null;
  prompts_with_third_party_citations_rate: number | null;
};

export type ProjectMetricGrowthOpportunity = {
  intent_key: PromptBucket;
  opportunity_score: number | null;
  prompt_count: number;
  core_prompt_count: number;
  supporting_prompt_count: number;
  mention_rate: number | null;
  average_rank: number | null;
  citation_rate: number | null;
};

export type ProjectReportMetricSnapshot = {
  project_id: string;
  latest_run_id: string;
  latest_run_at: string | null;
  metrics_source: string;
  visibility_score_scope: string;
  ai_visibility_score: number | null;
  visibility_score: number | null;
  mention_rate: number;
  average_rank: number | null;
  citation_rate: number;
  competitor_share: number;
  search_intent_breakdown: ProjectMetricSearchIntentEntry[];
  competitor_comparison: ProjectMetricCompetitorComparison;
  recommendation_quality: ProjectMetricRecommendationQuality | null;
  citation_evidence_strength: ProjectMetricCitationEvidenceStrength | null;
  growth_opportunities: ProjectMetricGrowthOpportunity[];
};

export type ClientReportMethodologyDetail = {
  label: string;
  value: string;
};

export type ClientReportIntentRow = {
  key: PromptBucket;
  label: string;
  visibilityScore: number | null;
  promptCount: number;
  corePromptCount: number | null;
  supportingPromptCount: number | null;
  scoredPromptCount: number | null;
  failedPromptCount: number | null;
  mentionRate: number | null;
  averageRank: number | null;
  citationRate: number | null;
};

export type ClientReportCompetitorRow = {
  name: string;
  appearsMoreOften: boolean;
  ranksHigher: boolean;
  recommendationStrength: string | null;
  mentionRate: number | null;
  averageRank: number | null;
  outrankRate: number | null;
  top3Rate: number | null;
  recommendationRate: number | null;
  mentionCount: number | null;
  isTracked: boolean | null;
};

export type ClientReportOpportunity = {
  title: string;
  summary: string;
  priority: "high" | "medium";
};

type RawGrowthOpportunityInput = {
  type?: string | null;
  prompt_bucket?: PromptBucket | string | null;
  competitor_name?: string | null;
  title?: string | null;
  summary?: string | null;
  priority?: "high" | "medium";
};

export type ClientReport = {
  sections: readonly (typeof CLIENT_REPORT_SECTION_TITLES)[number][];
  aiVisibilityScore: {
    title: "AI Visibility Score";
    score: number;
    description: string;
    mentionRate: number;
    averageRank: number | null;
    citationRate: number;
    competitorShare: number;
  };
  searchIntentBreakdown: ClientReportIntentRow[];
  competitorComparison: {
    competitors: ClientReportCompetitorRow[];
    areasWhereCompetitorsWin: string[];
  };
  recommendationQuality: {
    mentionedInAiAnswers: number | null;
    recommendedAsOption: number | null;
    top3Recommendation: number | null;
    topRecommendation: number | null;
    mentionedOnlyInPassing: number | null;
  };
  citationEvidenceStrength: {
    clientWebsiteCitationRate: number | null;
    thirdPartyCitationRate: number | null;
    competitorCitationRate: number | null;
    evidenceRichness: number | null;
  };
  growthOpportunities: ClientReportOpportunity[];
  methodology: {
    note: string;
    details: ClientReportMethodologyDetail[];
  };
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\s+/g, " ").trim();
}

function normalizeAliases(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(value.map((item) => normalizeText(item)).filter(Boolean)),
  );
}

function normalizeOptionalNumber(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return value;
}

function normalizeNumber(value: unknown, defaultValue = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return defaultValue;
  }

  return value;
}

function clampZeroToOne(value: number | null) {
  if (value == null) {
    return null;
  }

  return Math.min(1, Math.max(0, value));
}

function normalizeRate(value: unknown) {
  return clampZeroToOne(normalizeOptionalNumber(value)) ?? 0;
}

function normalizeOptionalRate(value: unknown) {
  return clampZeroToOne(normalizeOptionalNumber(value));
}

function normalizeCount(value: unknown) {
  return Math.max(0, normalizeNumber(value));
}

function normalizeBoolean(value: unknown) {
  return typeof value === "boolean" ? value : null;
}

function normalizePromptBucket(value: unknown): PromptBucket | null {
  const normalized = normalizeText(value);

  return PROMPT_BUCKETS.includes(normalized as PromptBucket)
    ? (normalized as PromptBucket)
    : null;
}

function normalizeStringList(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    const normalized = normalizeText(item);
    return normalized ? [normalized] : [];
  });
}

function normalizeStringNumberRecord(value: unknown) {
  if (!isObject(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .map(([key, entryValue]) => [key, normalizeCount(entryValue)] as const)
      .filter(([, entryValue]) => entryValue > 0),
  );
}

function normalizeMetricsRecord(value: unknown) {
  if (!isObject(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entryValue]) => {
      if (
        typeof entryValue === "number" ||
        typeof entryValue === "string" ||
        entryValue === null
      ) {
        return [[key, entryValue] as const];
      }

      return [];
    }),
  );
}

function normalizeProjectSnapshotProject(
  value: Record<string, unknown>,
): ProjectSnapshotProject {
  return {
    id: normalizeText(value.id),
    target_type: normalizeText(value.target_type) as ProjectRecord["target_type"],
    name: normalizeText(value.name),
    website_url: normalizeText(value.website_url) || null,
    category: normalizeText(value.category) || null,
    market: normalizeText(value.market) || null,
    country: normalizeText(value.country) || null,
    description: normalizeText(value.description) || null,
    aliases: normalizeAliases(value.aliases),
    created_at: normalizeText(value.created_at) || undefined,
    updated_at: normalizeText(value.updated_at) || undefined,
  };
}

function normalizeProjectSnapshotCompetitor(
  value: unknown,
): ProjectSnapshotCompetitor | null {
  if (!isObject(value)) {
    return null;
  }

  const name = normalizeText(value.name);

  if (!name) {
    return null;
  }

  return {
    id: normalizeText(value.id),
    name,
    website_url: normalizeText(value.website_url) || null,
    aliases: normalizeAliases(value.aliases),
    created_at: normalizeText(value.created_at) || "",
    updated_at: normalizeText(value.updated_at) || undefined,
  };
}

function normalizeTopCitedSource(value: unknown): TopCitedSource | null {
  if (!isObject(value)) {
    return null;
  }

  const url = normalizeText(value.url);
  const citationCount = normalizeCount(value.citation_count);

  if (!url || citationCount < 1) {
    return null;
  }

  return {
    url,
    citation_count: citationCount,
  };
}

function normalizeAiVisibilityScore(
  value: unknown,
): AnalysisRunV3AiVisibilityScore {
  const summary = isObject(value) ? value : {};

  return {
    score: normalizeOptionalNumber(summary.score),
    eligible_prompt_count: normalizeCount(summary.eligible_prompt_count),
    scored_prompt_count: normalizeCount(summary.scored_prompt_count),
    failed_prompt_count: normalizeCount(summary.failed_prompt_count),
    excluded_prompt_count: normalizeCount(summary.excluded_prompt_count),
  };
}

function normalizeV3SearchIntentEntry(
  value: unknown,
): AnalysisRunV3SearchIntentBreakdownEntry | null {
  if (!isObject(value)) {
    return null;
  }

  const promptBucket = normalizePromptBucket(value.prompt_bucket);

  if (!promptBucket) {
    return null;
  }

  return {
    prompt_bucket: promptBucket,
    average_target_visibility_score: normalizeOptionalNumber(
      value.average_target_visibility_score,
    ),
    prompt_count: normalizeCount(value.prompt_count),
    scored_prompt_count: normalizeCount(value.scored_prompt_count),
    failed_prompt_count: normalizeCount(value.failed_prompt_count),
  };
}

function normalizeV3CompetitorEntry(
  value: unknown,
): AnalysisRunV3CompetitorComparisonEntry | null {
  if (!isObject(value)) {
    return null;
  }

  const competitorName = normalizeText(value.competitor_name);

  if (!competitorName) {
    return null;
  }

  return {
    competitor_name: competitorName,
    prompt_count: normalizeCount(value.prompt_count),
    mention_rate: normalizeRate(value.mention_rate),
    average_rank: normalizeOptionalNumber(value.average_rank),
    outrank_rate: normalizeRate(value.outrank_rate),
    top_3_rate: normalizeRate(value.top_3_rate),
    recommendation_rate: normalizeRate(value.recommendation_rate),
  };
}

function normalizeV3RecommendationQuality(
  value: unknown,
): AnalysisRunV3RecommendationQuality {
  const summary = isObject(value) ? value : {};

  return {
    prompt_count: normalizeCount(summary.prompt_count),
    scored_prompt_count: normalizeCount(summary.scored_prompt_count),
    failed_prompt_count: normalizeCount(summary.failed_prompt_count),
    mention_rate: normalizeRate(summary.mention_rate),
    recommendation_rate: normalizeRate(summary.recommendation_rate),
    top_3_rate: normalizeRate(summary.top_3_rate),
    top_recommendation_rate: normalizeRate(summary.top_recommendation_rate),
    passing_mention_rate: normalizeRate(summary.passing_mention_rate),
  };
}

function normalizeV3CitationEvidenceStrength(
  value: unknown,
): AnalysisRunV3CitationEvidenceStrength {
  const summary = isObject(value) ? value : {};

  return {
    prompt_count: normalizeCount(summary.prompt_count),
    scored_prompt_count: normalizeCount(summary.scored_prompt_count),
    failed_prompt_count: normalizeCount(summary.failed_prompt_count),
    owned_citation_rate: normalizeRate(summary.owned_citation_rate),
    third_party_citation_rate: normalizeRate(summary.third_party_citation_rate),
    total_citation_rate: normalizeRate(summary.total_citation_rate),
    average_evidence_richness_score: normalizeOptionalRate(
      summary.average_evidence_richness_score,
    ),
  };
}

function normalizeV3GrowthOpportunity(
  value: unknown,
): AnalysisRunV3GrowthOpportunity | null {
  if (!isObject(value)) {
    return null;
  }

  const title = normalizeText(value.title);

  if (!title) {
    return null;
  }

  return {
    type: normalizeText(value.type),
    priority: normalizeText(value.priority) === "high" ? "high" : "medium",
    title,
    summary: normalizeText(value.summary),
    prompt_bucket: normalizePromptBucket(value.prompt_bucket),
    competitor_name: normalizeText(value.competitor_name) || null,
    prompt_ids: normalizeStringList(value.prompt_ids),
    metrics: normalizeMetricsRecord(value.metrics),
  };
}

function normalizeV3ScoreBreakdown(
  value: unknown,
): AnalysisRunV3ScoreBreakdown | null {
  if (!isObject(value)) {
    return null;
  }

  const competitorComparison = isObject(value.competitor_comparison)
    ? value.competitor_comparison
    : {};

  return {
    scoring_version: normalizeText(value.scoring_version),
    ai_visibility_score: normalizeAiVisibilityScore(value.ai_visibility_score),
    search_intent_breakdown: Array.isArray(value.search_intent_breakdown)
      ? value.search_intent_breakdown.flatMap((entry) => {
          const normalized = normalizeV3SearchIntentEntry(entry);
          return normalized ? [normalized] : [];
        })
      : [],
    competitor_comparison: {
      prompt_count: normalizeCount(competitorComparison.prompt_count),
      scored_prompt_count: normalizeCount(competitorComparison.scored_prompt_count),
      failed_prompt_count: normalizeCount(competitorComparison.failed_prompt_count),
      competitors: Array.isArray(competitorComparison.competitors)
        ? competitorComparison.competitors.flatMap((entry) => {
            const normalized = normalizeV3CompetitorEntry(entry);
            return normalized ? [normalized] : [];
          })
        : [],
    },
    recommendation_quality: normalizeV3RecommendationQuality(
      value.recommendation_quality,
    ),
    citation_evidence_strength: normalizeV3CitationEvidenceStrength(
      value.citation_evidence_strength,
    ),
    growth_opportunities: Array.isArray(value.growth_opportunities)
      ? value.growth_opportunities.flatMap((entry) => {
          const normalized = normalizeV3GrowthOpportunity(entry);
          return normalized ? [normalized] : [];
        })
      : [],
    score_scope: normalizeText(value.score_scope),
  };
}

function normalizeProjectMetricIntentEntry(
  value: unknown,
): ProjectMetricSearchIntentEntry | null {
  if (!isObject(value)) {
    return null;
  }

  const intentKey = normalizePromptBucket(value.intent_key);

  if (!intentKey) {
    return null;
  }

  return {
    intent_key: intentKey,
    visibility_score: normalizeOptionalNumber(value.visibility_score),
    prompt_count: normalizeCount(value.prompt_count),
    core_prompt_count: normalizeCount(value.core_prompt_count),
    supporting_prompt_count: normalizeCount(value.supporting_prompt_count),
    mention_rate: normalizeOptionalRate(value.mention_rate),
    average_rank: normalizeOptionalNumber(value.average_rank),
    citation_rate: normalizeOptionalRate(value.citation_rate),
    competitor_share: normalizeOptionalNumber(value.competitor_share),
  };
}

function normalizeProjectMetricTopCompetitor(
  value: unknown,
): ProjectMetricTopCompetitor | null {
  if (!isObject(value)) {
    return null;
  }

  const competitorName = normalizeText(value.competitor_name);

  if (!competitorName) {
    return null;
  }

  return {
    competitor_name: competitorName,
    mention_count: normalizeCount(value.mention_count),
    is_tracked: normalizeBoolean(value.is_tracked),
  };
}

function normalizeProjectMetricCompetitorComparison(
  value: unknown,
): ProjectMetricCompetitorComparison {
  const summary = isObject(value) ? value : {};

  return {
    tracked_competitor_count: normalizeCount(summary.tracked_competitor_count),
    average_competitor_mentions: normalizeOptionalNumber(
      summary.average_competitor_mentions,
    ),
    prompts_with_competitors_rate: normalizeOptionalRate(
      summary.prompts_with_competitors_rate,
    ),
    top_competitors: Array.isArray(summary.top_competitors)
      ? summary.top_competitors.flatMap((competitor) => {
          const normalized = normalizeProjectMetricTopCompetitor(competitor);
          return normalized ? [normalized] : [];
        })
      : [],
  };
}

function normalizeProjectMetricRecommendationQuality(
  value: unknown,
): ProjectMetricRecommendationQuality | null {
  if (!isObject(value)) {
    return null;
  }

  return {
    prompt_count: normalizeCount(value.prompt_count),
    recommendation_signal_count: normalizeCount(value.recommendation_signal_count),
    recommendation_signal_rate: normalizeOptionalRate(
      value.recommendation_signal_rate,
    ),
    average_actionability_score: normalizeOptionalRate(
      value.average_actionability_score,
    ),
    average_confidence_score: normalizeOptionalRate(value.average_confidence_score),
    recommendation_strength_breakdown: normalizeStringNumberRecord(
      value.recommendation_strength_breakdown,
    ),
    target_sentiment_breakdown: normalizeStringNumberRecord(
      value.target_sentiment_breakdown,
    ),
  };
}

function normalizeProjectMetricCitationEvidenceStrength(
  value: unknown,
): ProjectMetricCitationEvidenceStrength | null {
  if (!isObject(value)) {
    return null;
  }

  return {
    prompt_count: normalizeCount(value.prompt_count),
    citation_rate: normalizeOptionalRate(value.citation_rate),
    average_citation_count: normalizeOptionalNumber(value.average_citation_count),
    average_owned_citation_count: normalizeOptionalNumber(
      value.average_owned_citation_count,
    ),
    average_third_party_citation_count: normalizeOptionalNumber(
      value.average_third_party_citation_count,
    ),
    average_evidence_richness_score: normalizeOptionalRate(
      value.average_evidence_richness_score,
    ),
    prompts_with_owned_citations_rate: normalizeOptionalRate(
      value.prompts_with_owned_citations_rate,
    ),
    prompts_with_third_party_citations_rate: normalizeOptionalRate(
      value.prompts_with_third_party_citations_rate,
    ),
  };
}

function normalizeProjectMetricGrowthOpportunity(
  value: unknown,
): ProjectMetricGrowthOpportunity | null {
  if (!isObject(value)) {
    return null;
  }

  const intentKey = normalizePromptBucket(value.intent_key);

  if (!intentKey) {
    return null;
  }

  return {
    intent_key: intentKey,
    opportunity_score: normalizeOptionalNumber(value.opportunity_score),
    prompt_count: normalizeCount(value.prompt_count),
    core_prompt_count: normalizeCount(value.core_prompt_count),
    supporting_prompt_count: normalizeCount(value.supporting_prompt_count),
    mention_rate: normalizeOptionalRate(value.mention_rate),
    average_rank: normalizeOptionalNumber(value.average_rank),
    citation_rate: normalizeOptionalRate(value.citation_rate),
  };
}

function buildRawGrowthOpportunities(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
): RawGrowthOpportunityInput[] {
  if (summary?.v3_score_breakdown?.growth_opportunities.length) {
    return summary.v3_score_breakdown.growth_opportunities.map((opportunity) => ({
      type: opportunity.type,
      priority: opportunity.priority,
      title: opportunity.title,
      summary: opportunity.summary,
      prompt_bucket: opportunity.prompt_bucket,
      competitor_name: opportunity.competitor_name,
    }));
  }

  if (projectMetric?.growth_opportunities.length) {
    return projectMetric.growth_opportunities.map((opportunity) => ({
      type: "weak_bucket",
      priority:
        (opportunity.opportunity_score ?? 0) >= 75 ? "high" : ("medium" as const),
      title: "",
      summary: "",
      prompt_bucket: opportunity.intent_key,
      competitor_name: null,
    }));
  }

  return [];
}

function buildGrowthOpportunities(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
  searchIntentBreakdown: ClientReportIntentRow[],
  recommendationQuality: ClientReport["recommendationQuality"],
  citationEvidenceStrength: ClientReport["citationEvidenceStrength"],
  competitorRows: ClientReportCompetitorRow[],
) {
  const opportunities: ClientReportOpportunity[] = [];
  const seenTitles = new Set<string>();

  function addOpportunity(
    opportunity: ClientReportOpportunity | RawGrowthOpportunityInput | null,
  ) {
    if (!opportunity) {
      return;
    }

    let normalized: ClientReportOpportunity;

    if (
      !("type" in opportunity) &&
      typeof opportunity.title === "string" &&
      typeof opportunity.summary === "string" &&
      (opportunity.priority === "high" || opportunity.priority === "medium")
    ) {
      normalized = {
        title: opportunity.title,
        summary: opportunity.summary,
        priority: opportunity.priority,
      };
    } else {
      const friendlyCopy = getGrowthOpportunityCopy(opportunity);
      normalized = {
        title: friendlyCopy.title,
        summary: friendlyCopy.summary,
        priority: opportunity.priority === "high" ? "high" : "medium",
      };
    }

    if (!normalized.title || seenTitles.has(normalized.title)) {
      return;
    }

    seenTitles.add(normalized.title);
    opportunities.push(normalized);
  }

  for (const rawOpportunity of buildRawGrowthOpportunities(summary, projectMetric)) {
    addOpportunity(rawOpportunity);
  }

  const weakIntentRows = [...searchIntentBreakdown]
    .filter(
      (row) =>
        row.visibilityScore !== null &&
        Number.isFinite(row.visibilityScore) &&
        row.visibilityScore < 55,
    )
    .sort(
      (left, right) =>
        (left.visibilityScore ?? 0) - (right.visibilityScore ?? 0) ||
        left.label.localeCompare(right.label),
    );

  for (const intentRow of weakIntentRows.slice(0, 3)) {
    addOpportunity({
      prompt_bucket: intentRow.key,
      priority: (intentRow.visibilityScore ?? 0) < 40 ? "high" : "medium",
    });
  }

  if (
    recommendationQuality.recommendedAsOption !== null &&
    recommendationQuality.recommendedAsOption < 0.5
  ) {
    addOpportunity({
      type: "low_recommendation_quality",
      priority:
        recommendationQuality.recommendedAsOption < 0.3 ? "high" : "medium",
    });
  }

  const citationWeak =
    citationEvidenceStrength.clientWebsiteCitationRate !== null &&
    citationEvidenceStrength.clientWebsiteCitationRate < 0.5;
  const evidenceWeak =
    citationEvidenceStrength.evidenceRichness !== null &&
    citationEvidenceStrength.evidenceRichness < 0.55;

  if (citationWeak || evidenceWeak) {
    addOpportunity({
      type: "low_citation_strength",
      priority:
        citationEvidenceStrength.clientWebsiteCitationRate !== null &&
        citationEvidenceStrength.clientWebsiteCitationRate < 0.25
          ? "high"
          : "medium",
    });
  }

  const competitorGap = competitorRows.find(
    (competitor) => competitor.appearsMoreOften || competitor.ranksHigher,
  );

  if (competitorGap) {
    addOpportunity({
      type: "competitor_gap",
      competitor_name: competitorGap.name,
      priority: competitorGap.ranksHigher ? "high" : "medium",
    });
  }

  if (!opportunities.length) {
    addOpportunity({
      title: "Keep building consistent customer-proof content",
      summary:
        "Your report does not show a major gap right now, so the best next move is to keep strengthening proof, comparisons, and trusted citations.",
      priority: "medium",
    });
  }

  return opportunities.slice(0, 5);
}

function buildAreasWhereCompetitorsWin(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
  searchIntentBreakdown: ClientReportIntentRow[],
) {
  const areas = new Set<string>();

  for (const rawOpportunity of buildRawGrowthOpportunities(summary, projectMetric)) {
    if (rawOpportunity.prompt_bucket) {
      areas.add(getPromptBucketLabel(rawOpportunity.prompt_bucket));
    }
  }

  if (!areas.size) {
    for (const intentRow of searchIntentBreakdown
      .filter(
        (row) =>
          row.visibilityScore !== null &&
          Number.isFinite(row.visibilityScore) &&
          row.visibilityScore < 55,
      )
      .slice(0, 3)) {
      areas.add(intentRow.label);
    }
  }

  return Array.from(areas);
}

function buildSearchIntentBreakdown(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
) {
  const rowsByKey = new Map<PromptBucket, ClientReportIntentRow>(
    getOrderedPromptBucketLabels().map(({ key, label }) => [
      key,
      {
        key,
        label,
        visibilityScore: null,
        promptCount: 0,
        corePromptCount: null,
        supportingPromptCount: null,
        scoredPromptCount: null,
        failedPromptCount: null,
        mentionRate: null,
        averageRank: null,
        citationRate: null,
      },
    ]),
  );

  for (const entry of projectMetric?.search_intent_breakdown ?? []) {
    const current = rowsByKey.get(entry.intent_key);

    if (!current) {
      continue;
    }

    rowsByKey.set(entry.intent_key, {
      ...current,
      visibilityScore: entry.visibility_score,
      promptCount: entry.prompt_count,
      corePromptCount: entry.core_prompt_count,
      supportingPromptCount: entry.supporting_prompt_count,
      mentionRate: entry.mention_rate,
      averageRank: entry.average_rank,
      citationRate: entry.citation_rate,
    });
  }

  for (const entry of summary?.v3_score_breakdown?.search_intent_breakdown ?? []) {
    const current = rowsByKey.get(entry.prompt_bucket);

    if (!current) {
      continue;
    }

    rowsByKey.set(entry.prompt_bucket, {
      ...current,
      visibilityScore: entry.average_target_visibility_score,
      promptCount: entry.prompt_count,
      scoredPromptCount: entry.scored_prompt_count,
      failedPromptCount: entry.failed_prompt_count,
    });
  }

  return getOrderedPromptBucketLabels().map(
    ({ key }) => rowsByKey.get(key) as ClientReportIntentRow,
  );
}

function buildCompetitorComparison(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
  targetMentionRate: number,
  targetAverageRank: number | null,
  searchIntentBreakdown: ClientReportIntentRow[],
) {
  const competitorRows =
    summary?.v3_score_breakdown?.competitor_comparison.competitors.length
      ? summary.v3_score_breakdown.competitor_comparison.competitors
          .map<ClientReportCompetitorRow>((competitor) => {
            const ranksHigher =
              (competitor.average_rank != null &&
                targetAverageRank != null &&
                competitor.average_rank < targetAverageRank) ||
              competitor.outrank_rate >= 0.25;

            return {
              name: competitor.competitor_name,
              appearsMoreOften: competitor.mention_rate > targetMentionRate,
              ranksHigher,
              recommendationStrength: getRecommendationStrengthLabel(
                competitor.recommendation_rate,
              ),
              mentionRate: competitor.mention_rate,
              averageRank: competitor.average_rank,
              outrankRate: competitor.outrank_rate,
              top3Rate: competitor.top_3_rate,
              recommendationRate: competitor.recommendation_rate,
              mentionCount: competitor.prompt_count,
              isTracked: null,
            };
          })
          .sort(
            (left, right) =>
              (right.mentionRate ?? 0) - (left.mentionRate ?? 0) ||
              (right.outrankRate ?? 0) - (left.outrankRate ?? 0) ||
              left.name.localeCompare(right.name),
          )
      : (projectMetric?.competitor_comparison.top_competitors ?? [])
          .map<ClientReportCompetitorRow>((competitor) => ({
            name: competitor.competitor_name,
            appearsMoreOften: competitor.mention_count > 0,
            ranksHigher: false,
            recommendationStrength: null,
            mentionRate: null,
            averageRank: null,
            outrankRate: null,
            top3Rate: null,
            recommendationRate: null,
            mentionCount: competitor.mention_count,
            isTracked: competitor.is_tracked,
          }))
          .sort(
            (left, right) =>
              (right.mentionCount ?? 0) - (left.mentionCount ?? 0) ||
              left.name.localeCompare(right.name),
          );

  return {
    competitors: competitorRows,
    areasWhereCompetitorsWin: buildAreasWhereCompetitorsWin(
      summary,
      projectMetric,
      searchIntentBreakdown,
    ),
  };
}

function buildRecommendationQuality(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
) {
  const v3Recommendation = summary?.v3_score_breakdown?.recommendation_quality;

  return {
    mentionedInAiAnswers: v3Recommendation?.mention_rate ?? summary?.mention_rate ?? projectMetric?.mention_rate ?? null,
    recommendedAsOption:
      v3Recommendation?.recommendation_rate ??
      projectMetric?.recommendation_quality?.recommendation_signal_rate ??
      null,
    top3Recommendation: v3Recommendation?.top_3_rate ?? null,
    topRecommendation: v3Recommendation?.top_recommendation_rate ?? null,
    mentionedOnlyInPassing: v3Recommendation?.passing_mention_rate ?? null,
  };
}

function buildCitationEvidenceStrength(
  summary: AnalysisRunSummary | null,
  projectMetric: ProjectReportMetricSnapshot | null,
) {
  const v3Citation = summary?.v3_score_breakdown?.citation_evidence_strength;
  const metricCitation = projectMetric?.citation_evidence_strength;

  return {
    clientWebsiteCitationRate:
      v3Citation?.owned_citation_rate ??
      metricCitation?.prompts_with_owned_citations_rate ??
      null,
    thirdPartyCitationRate:
      v3Citation?.third_party_citation_rate ??
      metricCitation?.prompts_with_third_party_citations_rate ??
      summary?.citation_rate ??
      projectMetric?.citation_rate ??
      null,
    competitorCitationRate: null,
    evidenceRichness:
      v3Citation?.average_evidence_richness_score ??
      metricCitation?.average_evidence_richness_score ??
      null,
  };
}

function buildMethodologyDetails(input?: {
  corePromptSetVersion?: string | null;
  evaluatorVersion?: string | null;
  kpiSchemaVersion?: string | null;
}) {
  const details: ClientReportMethodologyDetail[] = [];

  const corePromptSetVersion = normalizeText(input?.corePromptSetVersion);
  const evaluatorVersion = normalizeText(input?.evaluatorVersion);
  const kpiSchemaVersion = normalizeText(input?.kpiSchemaVersion);

  if (corePromptSetVersion) {
    details.push({
      label: "Core prompt set version",
      value: corePromptSetVersion,
    });
  }

  if (evaluatorVersion) {
    details.push({
      label: "Evaluator version",
      value: evaluatorVersion,
    });
  }

  if (kpiSchemaVersion) {
    details.push({
      label: "KPI schema version",
      value: kpiSchemaVersion,
    });
  }

  return details;
}

export function buildProjectSnapshot(
  project: ProjectRecord,
  competitors: CompetitorRecord[],
): ProjectSnapshot {
  return {
    project: {
      id: project.id,
      target_type: project.target_type,
      name: project.name,
      website_url: project.website_url,
      category: project.category,
      market: project.market,
      country: project.country,
      description: project.description,
      aliases: [...project.aliases],
      created_at: project.created_at,
      updated_at: project.updated_at,
    },
    competitors: competitors.map((competitor) => ({
      id: competitor.id,
      name: competitor.name,
      website_url: competitor.website_url,
      aliases: [...competitor.aliases],
      created_at: competitor.created_at,
      updated_at: competitor.updated_at,
    })),
  };
}

export function buildTopCitedSources(
  sourceUrlsByItem: Array<readonly string[]>,
  limit = 5,
) {
  const citationCountByUrl = new Map<string, number>();

  for (const sourceUrls of sourceUrlsByItem) {
    for (const url of sourceUrls) {
      citationCountByUrl.set(url, (citationCountByUrl.get(url) ?? 0) + 1);
    }
  }

  return Array.from(citationCountByUrl.entries())
    .map(([url, citation_count]) => ({
      url,
      citation_count,
    }))
    .sort(
      (left, right) =>
        right.citation_count - left.citation_count ||
        left.url.localeCompare(right.url),
    )
    .slice(0, limit);
}

export function normalizeProjectSnapshot(value: unknown): ProjectSnapshot | null {
  if (!isObject(value)) {
    return null;
  }

  const rawProject = isObject(value.project) ? value.project : value;
  const rawCompetitors = Array.isArray(value.competitors) ? value.competitors : [];
  const project = normalizeProjectSnapshotProject(rawProject);

  if (!project.name) {
    return null;
  }

  return {
    project,
    competitors: rawCompetitors.flatMap((competitor) => {
      const normalized = normalizeProjectSnapshotCompetitor(competitor);
      return normalized ? [normalized] : [];
    }),
  };
}

export function normalizeProjectReportMetricSnapshot(
  value: unknown,
): ProjectReportMetricSnapshot | null {
  if (!isObject(value)) {
    return null;
  }

  const projectId = normalizeText(value.project_id);

  if (!projectId) {
    return null;
  }

  return {
    project_id: projectId,
    latest_run_id: normalizeText(value.latest_run_id),
    latest_run_at: normalizeText(value.latest_run_at) || null,
    metrics_source: normalizeText(value.metrics_source) || "project_metrics",
    visibility_score_scope:
      normalizeText(value.visibility_score_scope) || "core_only",
    ai_visibility_score:
      normalizeOptionalNumber(value.ai_visibility_score) ??
      normalizeOptionalNumber(value.visibility_score),
    visibility_score: normalizeOptionalNumber(value.visibility_score),
    mention_rate: normalizeRate(value.mention_rate),
    average_rank: normalizeOptionalNumber(value.average_rank),
    citation_rate: normalizeRate(value.citation_rate),
    competitor_share: normalizeNumber(value.competitor_share),
    search_intent_breakdown: Array.isArray(value.search_intent_breakdown)
      ? value.search_intent_breakdown.flatMap((entry) => {
          const normalized = normalizeProjectMetricIntentEntry(entry);
          return normalized ? [normalized] : [];
        })
      : [],
    competitor_comparison: normalizeProjectMetricCompetitorComparison(
      value.competitor_comparison,
    ),
    recommendation_quality: normalizeProjectMetricRecommendationQuality(
      value.recommendation_quality,
    ),
    citation_evidence_strength: normalizeProjectMetricCitationEvidenceStrength(
      value.citation_evidence_strength,
    ),
    growth_opportunities: Array.isArray(value.growth_opportunities)
      ? value.growth_opportunities.flatMap((entry) => {
          const normalized = normalizeProjectMetricGrowthOpportunity(entry);
          return normalized ? [normalized] : [];
        })
      : [],
  };
}

export function normalizeRunSummary(value: unknown): AnalysisRunSummary {
  const summary = isObject(value) ? value : {};
  const topCitedSources = Array.isArray(summary.top_cited_sources)
    ? summary.top_cited_sources.flatMap((source) => {
        const normalized = normalizeTopCitedSource(source);
        return normalized ? [normalized] : [];
      })
    : [];

  return {
    mode: normalizeText(summary.mode) || "web_assisted",
    rule_version: normalizeText(summary.rule_version),
    prompt_count: normalizeCount(summary.prompt_count),
    completed_count: normalizeCount(summary.completed_count),
    failed_count: normalizeCount(summary.failed_count),
    mention_rate: normalizeRate(summary.mention_rate),
    average_rank: normalizeOptionalNumber(summary.average_rank),
    citation_rate: normalizeRate(summary.citation_rate),
    competitor_share: normalizeNumber(summary.competitor_share),
    visibility_score: normalizeNumber(summary.visibility_score),
    top_cited_sources: topCitedSources,
    v3_score_breakdown: normalizeV3ScoreBreakdown(summary.v3_score_breakdown),
  };
}

export function buildClientReport(
  input: {
    summary?: AnalysisRunSummary | null;
    projectMetric?: ProjectReportMetricSnapshot | null;
    methodology?: {
      corePromptSetVersion?: string | null;
      evaluatorVersion?: string | null;
      kpiSchemaVersion?: string | null;
    };
  } = {},
): ClientReport {
  const summary = input.summary ?? null;
  const projectMetric = input.projectMetric ?? null;
  const searchIntentBreakdown = buildSearchIntentBreakdown(summary, projectMetric);
  const recommendationQuality = buildRecommendationQuality(summary, projectMetric);
  const citationEvidenceStrength = buildCitationEvidenceStrength(
    summary,
    projectMetric,
  );
  const targetMentionRate =
    recommendationQuality.mentionedInAiAnswers ??
    summary?.mention_rate ??
    projectMetric?.mention_rate ??
    0;
  const targetAverageRank =
    summary?.average_rank ?? projectMetric?.average_rank ?? null;
  const competitorComparison = buildCompetitorComparison(
    summary,
    projectMetric,
    targetMentionRate,
    targetAverageRank,
    searchIntentBreakdown,
  );
  const growthOpportunities = buildGrowthOpportunities(
    summary,
    projectMetric,
    searchIntentBreakdown,
    recommendationQuality,
    citationEvidenceStrength,
    competitorComparison.competitors,
  );
  const aiVisibilityScore =
    summary?.v3_score_breakdown?.ai_visibility_score.score ??
    projectMetric?.ai_visibility_score ??
    summary?.visibility_score ??
    projectMetric?.visibility_score ??
    0;

  return {
    sections: CLIENT_REPORT_SECTION_TITLES,
    aiVisibilityScore: {
      title: "AI Visibility Score",
      score: aiVisibilityScore,
      description:
        "Your AI Visibility Score shows how often and how strongly your business appears in realistic AI customer searches.",
      mentionRate: summary?.mention_rate ?? projectMetric?.mention_rate ?? 0,
      averageRank: summary?.average_rank ?? projectMetric?.average_rank ?? null,
      citationRate: summary?.citation_rate ?? projectMetric?.citation_rate ?? 0,
      competitorShare:
        summary?.competitor_share ?? projectMetric?.competitor_share ?? 0,
    },
    searchIntentBreakdown,
    competitorComparison,
    recommendationQuality,
    citationEvidenceStrength,
    growthOpportunities,
    methodology: {
      note: CLIENT_REPORT_METHODOLOGY_NOTE,
      details: buildMethodologyDetails(input.methodology),
    },
  };
}

export function getSourceLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function formatRunStatus(status: string) {
  return status
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
