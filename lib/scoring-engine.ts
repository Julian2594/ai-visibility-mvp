import {
  PROMPT_BUCKETS,
  type PromptBucket,
  type PromptRole,
} from "./prompt-v3-domain.ts";

export const SCORING_VERSION = "visibility-scoring-v1";

export type ScoringMentionType =
  | "not_mentioned"
  | "passing_mention"
  | "recommended_option"
  | "top_recommendation";

export type ScoringRecommendationStrength =
  | "none"
  | "weak"
  | "moderate"
  | "strong"
  | "low"
  | "medium"
  | "high";

export type ScoringSentiment =
  | "positive"
  | "neutral"
  | "mixed"
  | "negative"
  | "unknown";

export type ScoringCompetitorResult = {
  name: string;
  mentioned: boolean;
  rank_position: number | null;
  recommendation_strength?: ScoringRecommendationStrength | null;
  sentiment?: ScoringSentiment | null;
};

export type CompletedPromptScoringInput = {
  id: string;
  prompt_role: PromptRole;
  prompt_bucket: PromptBucket | null;
  counts_toward_visibility_score: boolean;
  status: "completed";
  target_mentioned: boolean;
  target_rank_position: number | null;
  target_mention_type?: ScoringMentionType | null;
  recommendation_strength?: ScoringRecommendationStrength | null;
  target_sentiment?: ScoringSentiment | null;
  confidence_score: number | null;
  owned_citation_count: number;
  third_party_citation_count: number;
  citation_count?: number | null;
  evidence_richness_score?: number | null;
  competitor_results?: readonly ScoringCompetitorResult[];
};

export type FailedPromptScoringInput = {
  id: string;
  prompt_role: PromptRole;
  prompt_bucket: PromptBucket | null;
  counts_toward_visibility_score: boolean;
  status: "failed";
  error: {
    code: string;
    message: string;
  };
};

export type PromptScoringInput =
  | CompletedPromptScoringInput
  | FailedPromptScoringInput;

export type PromptScoreComponents = {
  mention_score: number;
  rank_score: number;
  recommendation_score: number;
  sentiment_score: number;
  citation_score: number;
  confidence_score: number;
};

export type RecommendationScoreBreakdown = {
  score: number;
  source:
    | "mention_type"
    | "recommendation_strength"
    | "mentioned_default"
    | "not_mentioned";
  level:
    | "top_recommendation"
    | "recommendation"
    | "passing_mention"
    | "not_mentioned";
  mention_type: ScoringMentionType | null;
  recommendation_strength: "none" | "weak" | "moderate" | "strong" | null;
};

export type SuccessfulPromptScore = {
  id: string;
  prompt_role: PromptRole;
  prompt_bucket: PromptBucket | null;
  counts_toward_visibility_score: boolean;
  is_main_score_eligible: boolean;
  status: "scored";
  target_mentioned: boolean;
  target_rank_position: number | null;
  target_mention_type: ScoringMentionType | null;
  recommendation_strength: "none" | "weak" | "moderate" | "strong" | null;
  recommendation_level:
    | "top_recommendation"
    | "recommendation"
    | "passing_mention"
    | "not_mentioned";
  recommendation_source:
    | "mention_type"
    | "recommendation_strength"
    | "mentioned_default"
    | "not_mentioned";
  target_sentiment: ScoringSentiment;
  owned_citation_count: number;
  third_party_citation_count: number;
  citation_count: number;
  evidence_richness_score: number | null;
  confidence_score: number;
  target_visibility_score: number;
  score_components: PromptScoreComponents;
  competitor_results: readonly ScoringCompetitorResult[];
};

export type FailedPromptScore = {
  id: string;
  prompt_role: PromptRole;
  prompt_bucket: PromptBucket | null;
  counts_toward_visibility_score: boolean;
  is_main_score_eligible: boolean;
  status: "failed";
  error: {
    code: string;
    message: string;
  };
};

export type PromptScoreResult = SuccessfulPromptScore | FailedPromptScore;

export type AiVisibilityScoreSummary = {
  score: number | null;
  eligible_prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
  excluded_prompt_count: number;
};

export type SearchIntentBreakdownEntry = {
  prompt_bucket: PromptBucket;
  average_target_visibility_score: number | null;
  prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
};

export type CompetitorComparisonEntry = {
  competitor_name: string;
  prompt_count: number;
  mention_rate: number;
  average_rank: number | null;
  outrank_rate: number;
  top_3_rate: number;
  recommendation_rate: number;
};

export type RecommendationQualitySummary = {
  prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
  mention_rate: number;
  recommendation_rate: number;
  top_3_rate: number;
  top_recommendation_rate: number;
  passing_mention_rate: number;
};

export type CitationEvidenceStrengthSummary = {
  prompt_count: number;
  scored_prompt_count: number;
  failed_prompt_count: number;
  owned_citation_rate: number;
  third_party_citation_rate: number;
  total_citation_rate: number;
  average_evidence_richness_score: number | null;
};

export type GrowthOpportunity = {
  type:
    | "weak_bucket"
    | "competitor_gap"
    | "low_recommendation_quality"
    | "low_citation_strength"
    | "exploratory_gap";
  priority: "high" | "medium";
  title: string;
  summary: string;
  prompt_bucket: PromptBucket | null;
  competitor_name: string | null;
  prompt_ids: string[];
  metrics: Record<string, number | string | null>;
};

export type ScoringEngineResult = {
  scoring_version: typeof SCORING_VERSION;
  prompt_results: PromptScoreResult[];
  failures: FailedPromptScore[];
  ai_visibility_score: AiVisibilityScoreSummary;
  search_intent_breakdown: SearchIntentBreakdownEntry[];
  competitor_comparison: {
    prompt_count: number;
    scored_prompt_count: number;
    failed_prompt_count: number;
    competitors: CompetitorComparisonEntry[];
  };
  recommendation_quality: RecommendationQualitySummary;
  citation_evidence_strength: CitationEvidenceStrengthSummary;
  growth_opportunities: GrowthOpportunity[];
};

const MAIN_SCORE_ROLE: PromptRole = "core";
const COMPETITOR_COMPARISON_ROLES: ReadonlySet<PromptRole> = new Set([
  "core",
  "diagnostic",
]);

const WEAK_BUCKET_SCORE_THRESHOLD = 55;
const EXPLORATORY_GAP_SCORE_THRESHOLD = 45;
const LOW_RECOMMENDATION_RATE_THRESHOLD = 0.5;
const LOW_TOP_RECOMMENDATION_RATE_THRESHOLD = 0.15;
const LOW_OWNED_CITATION_RATE_THRESHOLD = 0.5;
const LOW_EVIDENCE_RICHNESS_THRESHOLD = 0.55;
const COMPETITOR_MENTION_GAP_THRESHOLD = 0.35;
const COMPETITOR_OUTRANK_GAP_THRESHOLD = 0.2;

function roundTo(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function average(values: readonly number[]) {
  if (!values.length) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clampZeroToOne(value: number) {
  if (!Number.isFinite(value)) {
    throw new Error("Expected a finite number.");
  }

  return Math.min(1, Math.max(0, value));
}

function normalizeCount(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, value);
}

function normalizeOptionalUnitInterval(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return clampZeroToOne(value);
}

function normalizeMentionType(
  value: ScoringMentionType | null | undefined,
  mentioned: boolean,
) {
  if (!mentioned) {
    return "not_mentioned" as const;
  }

  if (
    value === "passing_mention" ||
    value === "recommended_option" ||
    value === "top_recommendation"
  ) {
    return value;
  }

  return null;
}

function normalizeRecommendationStrength(
  value: ScoringRecommendationStrength | null | undefined,
) {
  switch (value) {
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

function normalizeSentiment(value: ScoringSentiment | null | undefined) {
  switch (value) {
    case "positive":
    case "neutral":
    case "mixed":
    case "negative":
      return value;
    default:
      return "unknown" as const;
  }
}

function compareRankPositions(
  leftRank: number | null | undefined,
  rightRank: number | null | undefined,
) {
  const left = typeof leftRank === "number" ? leftRank : Number.MAX_SAFE_INTEGER;
  const right =
    typeof rightRank === "number" ? rightRank : Number.MAX_SAFE_INTEGER;

  return left - right;
}

export function isMainScoreEligible(
  prompt: Pick<
    PromptScoringInput,
    "prompt_role" | "counts_toward_visibility_score"
  >,
) {
  return (
    prompt.prompt_role === MAIN_SCORE_ROLE &&
    prompt.counts_toward_visibility_score
  );
}

export function calculateMentionScore(mentioned: boolean) {
  return mentioned ? 1 : 0;
}

export function calculateRankScore(
  mentioned: boolean,
  rankPosition: number | null,
) {
  if (!mentioned) {
    return 0;
  }

  switch (rankPosition) {
    case 1:
      return 1;
    case 2:
      return 0.85;
    case 3:
      return 0.7;
    case 4:
      return 0.55;
    case 5:
      return 0.4;
    default:
      if (
        typeof rankPosition === "number" &&
        Number.isInteger(rankPosition) &&
        rankPosition >= 6 &&
        rankPosition <= 10
      ) {
        return 0.25;
      }

      return 0.2;
  }
}

export function calculateRecommendationScore(input: {
  mentioned: boolean;
  mention_type?: ScoringMentionType | null;
  recommendation_strength?: ScoringRecommendationStrength | null;
}): RecommendationScoreBreakdown {
  if (!input.mentioned) {
    return {
      score: 0,
      source: "not_mentioned",
      level: "not_mentioned",
      mention_type: "not_mentioned",
      recommendation_strength: "none",
    };
  }

  const mentionType = normalizeMentionType(input.mention_type, true);

  switch (mentionType) {
    case "top_recommendation":
      return {
        score: 1,
        source: "mention_type",
        level: "top_recommendation",
        mention_type: mentionType,
        recommendation_strength: null,
      };
    case "recommended_option":
      return {
        score: 0.75,
        source: "mention_type",
        level: "recommendation",
        mention_type: mentionType,
        recommendation_strength: null,
      };
    case "passing_mention":
      return {
        score: 0.3,
        source: "mention_type",
        level: "passing_mention",
        mention_type: mentionType,
        recommendation_strength: null,
      };
    default:
      break;
  }

  const recommendationStrength = normalizeRecommendationStrength(
    input.recommendation_strength,
  );

  switch (recommendationStrength) {
    case "strong":
      return {
        score: 1,
        source: "recommendation_strength",
        level: "recommendation",
        mention_type: null,
        recommendation_strength: recommendationStrength,
      };
    case "moderate":
      return {
        score: 0.7,
        source: "recommendation_strength",
        level: "recommendation",
        mention_type: null,
        recommendation_strength: recommendationStrength,
      };
    case "weak":
      return {
        score: 0.35,
        source: "recommendation_strength",
        level: "passing_mention",
        mention_type: null,
        recommendation_strength: recommendationStrength,
      };
    case "none":
      return {
        score: 0,
        source: "recommendation_strength",
        level: "not_mentioned",
        mention_type: null,
        recommendation_strength: recommendationStrength,
      };
    default:
      return {
        score: 0.3,
        source: "mentioned_default",
        level: "passing_mention",
        mention_type: null,
        recommendation_strength: null,
      };
  }
}

export function calculateSentimentScore(sentiment: ScoringSentiment | null | undefined) {
  switch (normalizeSentiment(sentiment)) {
    case "positive":
      return 1;
    case "neutral":
      return 0.6;
    case "mixed":
      return 0.4;
    case "negative":
      return 0.2;
    case "unknown":
    default:
      return 0.5;
  }
}

export function calculateCitationScore(ownedCitationCount: number) {
  return roundTo(Math.min(1, normalizeCount(ownedCitationCount) / 2), 4);
}

function buildFailedPromptScore(
  prompt: PromptScoringInput,
  error: { code: string; message: string },
): FailedPromptScore {
  return {
    id: prompt.id,
    prompt_role: prompt.prompt_role,
    prompt_bucket: prompt.prompt_bucket,
    counts_toward_visibility_score: prompt.counts_toward_visibility_score,
    is_main_score_eligible: isMainScoreEligible(prompt),
    status: "failed",
    error,
  };
}

export function scorePromptResult(prompt: PromptScoringInput): PromptScoreResult {
  if (prompt.status === "failed") {
    return buildFailedPromptScore(prompt, prompt.error);
  }

  const confidenceScore = normalizeOptionalUnitInterval(prompt.confidence_score);

  if (confidenceScore === null) {
    return buildFailedPromptScore(prompt, {
      code: "missing_confidence_score",
      message:
        "Completed prompt results must include a finite confidence_score between 0 and 1.",
    });
  }

  const targetMentioned = Boolean(prompt.target_mentioned);
  const recommendation = calculateRecommendationScore({
    mentioned: targetMentioned,
    mention_type: prompt.target_mention_type,
    recommendation_strength: prompt.recommendation_strength,
  });
  const targetSentiment = normalizeSentiment(prompt.target_sentiment);
  const citationCount = Math.max(
    normalizeCount(prompt.citation_count),
    normalizeCount(prompt.owned_citation_count) +
      normalizeCount(prompt.third_party_citation_count),
  );
  const scoreComponents: PromptScoreComponents = {
    mention_score: calculateMentionScore(targetMentioned),
    rank_score: calculateRankScore(targetMentioned, prompt.target_rank_position),
    recommendation_score: recommendation.score,
    sentiment_score: calculateSentimentScore(targetSentiment),
    citation_score: calculateCitationScore(prompt.owned_citation_count),
    confidence_score: confidenceScore,
  };
  const weightedScore =
    0.45 * scoreComponents.mention_score +
    0.25 * scoreComponents.rank_score +
    0.15 * scoreComponents.recommendation_score +
    0.1 * scoreComponents.sentiment_score +
    0.05 * scoreComponents.citation_score;

  return {
    id: prompt.id,
    prompt_role: prompt.prompt_role,
    prompt_bucket: prompt.prompt_bucket,
    counts_toward_visibility_score: prompt.counts_toward_visibility_score,
    is_main_score_eligible: isMainScoreEligible(prompt),
    status: "scored",
    target_mentioned: targetMentioned,
    target_rank_position: prompt.target_rank_position,
    target_mention_type: recommendation.mention_type,
    recommendation_strength: recommendation.recommendation_strength,
    recommendation_level: recommendation.level,
    recommendation_source: recommendation.source,
    target_sentiment: targetSentiment,
    owned_citation_count: normalizeCount(prompt.owned_citation_count),
    third_party_citation_count: normalizeCount(prompt.third_party_citation_count),
    citation_count: citationCount,
    evidence_richness_score: normalizeOptionalUnitInterval(
      prompt.evidence_richness_score,
    ),
    confidence_score: confidenceScore,
    target_visibility_score: roundTo(100 * weightedScore * confidenceScore, 2),
    score_components: scoreComponents,
    competitor_results: [...(prompt.competitor_results ?? [])],
  };
}

function buildAiVisibilityScoreSummary(promptResults: readonly PromptScoreResult[]) {
  const eligiblePromptCount = promptResults.filter((prompt) =>
    isMainScoreEligible(prompt),
  ).length;
  const eligibleScoredPrompts = promptResults.filter(
    (prompt): prompt is SuccessfulPromptScore =>
      prompt.status === "scored" && prompt.is_main_score_eligible,
  );
  const failedPromptCount = promptResults.filter(
    (prompt) => prompt.status === "failed" && prompt.is_main_score_eligible,
  ).length;

  return {
    score: roundAverage(
      eligibleScoredPrompts.map((prompt) => prompt.target_visibility_score),
      2,
    ),
    eligible_prompt_count: eligiblePromptCount,
    scored_prompt_count: eligibleScoredPrompts.length,
    failed_prompt_count: failedPromptCount,
    excluded_prompt_count: promptResults.length - eligiblePromptCount,
  } satisfies AiVisibilityScoreSummary;
}

function roundAverage(values: readonly number[], decimals: number) {
  const value = average(values);
  return value === null ? null : roundTo(value, decimals);
}

function buildSearchIntentBreakdown(promptResults: readonly PromptScoreResult[]) {
  return PROMPT_BUCKETS.map((promptBucket) => {
    const promptsInBucket = promptResults.filter(
      (prompt) =>
        prompt.prompt_role === "core" && prompt.prompt_bucket === promptBucket,
    );

    if (!promptsInBucket.length) {
      return null;
    }

    const scoredPrompts = promptsInBucket.filter(
      (prompt): prompt is SuccessfulPromptScore => prompt.status === "scored",
    );

    return {
      prompt_bucket: promptBucket,
      average_target_visibility_score: roundAverage(
        scoredPrompts.map((prompt) => prompt.target_visibility_score),
        2,
      ),
      prompt_count: promptsInBucket.length,
      scored_prompt_count: scoredPrompts.length,
      failed_prompt_count: promptsInBucket.length - scoredPrompts.length,
    } satisfies SearchIntentBreakdownEntry;
  }).filter((entry): entry is SearchIntentBreakdownEntry => entry !== null);
}

function buildCompetitorComparison(promptResults: readonly PromptScoreResult[]) {
  const relevantPrompts = promptResults.filter((prompt) =>
    COMPETITOR_COMPARISON_ROLES.has(prompt.prompt_role),
  );
  const scoredPrompts = relevantPrompts.filter(
    (prompt): prompt is SuccessfulPromptScore => prompt.status === "scored",
  );
  const denominator = scoredPrompts.length;
  const competitorStats = new Map<
    string,
    {
      mentionedCount: number;
      outrankCount: number;
      top3Count: number;
      recommendationCount: number;
      rankValues: number[];
    }
  >();

  for (const prompt of scoredPrompts) {
    for (const competitor of prompt.competitor_results) {
      if (!competitor.mentioned) {
        continue;
      }

      const current = competitorStats.get(competitor.name) ?? {
        mentionedCount: 0,
        outrankCount: 0,
        top3Count: 0,
        recommendationCount: 0,
        rankValues: [],
      };

      current.mentionedCount += 1;

      if (
        !prompt.target_mentioned ||
        compareRankPositions(
          competitor.rank_position,
          prompt.target_rank_position,
        ) < 0
      ) {
        current.outrankCount += 1;
      }

      if (
        typeof competitor.rank_position === "number" &&
        competitor.rank_position >= 1 &&
        competitor.rank_position <= 3
      ) {
        current.top3Count += 1;
      }

      const competitorStrength = normalizeRecommendationStrength(
        competitor.recommendation_strength,
      );

      if (
        competitorStrength === "strong" ||
        competitorStrength === "moderate"
      ) {
        current.recommendationCount += 1;
      }

      if (typeof competitor.rank_position === "number") {
        current.rankValues.push(competitor.rank_position);
      }

      competitorStats.set(competitor.name, current);
    }
  }

  const promptCount = relevantPrompts.length;
  const scoredPromptCount = scoredPrompts.length;

  const competitors = Array.from(competitorStats.entries())
    .map(([competitorName, stats]) => ({
      competitor_name: competitorName,
      prompt_count: promptCount,
      mention_rate: denominator
        ? roundTo(stats.mentionedCount / denominator, 4)
        : 0,
      average_rank: roundAverage(stats.rankValues, 2),
      outrank_rate: denominator
        ? roundTo(stats.outrankCount / denominator, 4)
        : 0,
      top_3_rate: denominator ? roundTo(stats.top3Count / denominator, 4) : 0,
      recommendation_rate: denominator
        ? roundTo(stats.recommendationCount / denominator, 4)
        : 0,
    }))
    .sort(
      (left, right) =>
        right.mention_rate - left.mention_rate ||
        right.outrank_rate - left.outrank_rate ||
        left.competitor_name.localeCompare(right.competitor_name),
    );

  return {
    prompt_count: promptCount,
    scored_prompt_count: scoredPromptCount,
    failed_prompt_count: relevantPrompts.length - scoredPromptCount,
    competitors,
  };
}

function buildRecommendationQualitySummary(
  promptResults: readonly PromptScoreResult[],
) {
  const relevantPrompts = promptResults.filter(
    (prompt) => prompt.prompt_role === "core",
  );
  const scoredPrompts = relevantPrompts.filter(
    (prompt): prompt is SuccessfulPromptScore => prompt.status === "scored",
  );
  const denominator = scoredPrompts.length;
  const mentionCount = scoredPrompts.filter((prompt) => prompt.target_mentioned).length;
  const recommendationCount = scoredPrompts.filter(
    (prompt) =>
      prompt.recommendation_level === "recommendation" ||
      prompt.recommendation_level === "top_recommendation",
  ).length;
  const topThreeCount = scoredPrompts.filter(
    (prompt) =>
      typeof prompt.target_rank_position === "number" &&
      prompt.target_rank_position >= 1 &&
      prompt.target_rank_position <= 3,
  ).length;
  const topRecommendationCount = scoredPrompts.filter(
    (prompt) => prompt.recommendation_level === "top_recommendation",
  ).length;
  const passingMentionCount = scoredPrompts.filter(
    (prompt) => prompt.recommendation_level === "passing_mention",
  ).length;

  return {
    prompt_count: relevantPrompts.length,
    scored_prompt_count: scoredPrompts.length,
    failed_prompt_count: relevantPrompts.length - scoredPrompts.length,
    mention_rate: denominator ? roundTo(mentionCount / denominator, 4) : 0,
    recommendation_rate: denominator
      ? roundTo(recommendationCount / denominator, 4)
      : 0,
    top_3_rate: denominator ? roundTo(topThreeCount / denominator, 4) : 0,
    top_recommendation_rate: denominator
      ? roundTo(topRecommendationCount / denominator, 4)
      : 0,
    passing_mention_rate: denominator
      ? roundTo(passingMentionCount / denominator, 4)
      : 0,
  } satisfies RecommendationQualitySummary;
}

function buildCitationEvidenceStrengthSummary(
  promptResults: readonly PromptScoreResult[],
) {
  const relevantPrompts = promptResults.filter(
    (prompt) => prompt.prompt_role === "core",
  );
  const scoredPrompts = relevantPrompts.filter(
    (prompt): prompt is SuccessfulPromptScore => prompt.status === "scored",
  );
  const denominator = scoredPrompts.length;

  return {
    prompt_count: relevantPrompts.length,
    scored_prompt_count: scoredPrompts.length,
    failed_prompt_count: relevantPrompts.length - scoredPrompts.length,
    owned_citation_rate: denominator
      ? roundTo(
          scoredPrompts.filter((prompt) => prompt.owned_citation_count > 0).length /
            denominator,
          4,
        )
      : 0,
    third_party_citation_rate: denominator
      ? roundTo(
          scoredPrompts.filter((prompt) => prompt.third_party_citation_count > 0)
            .length / denominator,
          4,
        )
      : 0,
    total_citation_rate: denominator
      ? roundTo(
          scoredPrompts.filter((prompt) => prompt.citation_count > 0).length /
            denominator,
          4,
        )
      : 0,
    average_evidence_richness_score: roundAverage(
      scoredPrompts
        .map((prompt) => prompt.evidence_richness_score)
        .filter((score): score is number => typeof score === "number"),
      4,
    ),
  } satisfies CitationEvidenceStrengthSummary;
}

function buildWeakBucketOpportunities(
  promptResults: readonly PromptScoreResult[],
  searchIntentBreakdown: readonly SearchIntentBreakdownEntry[],
): GrowthOpportunity[] {
  const promptIdsByBucket = new Map<PromptBucket, string[]>();

  for (const prompt of promptResults) {
    if (
      prompt.prompt_role === "core" &&
      prompt.prompt_bucket &&
      prompt.status === "scored"
    ) {
      const bucketPromptIds = promptIdsByBucket.get(prompt.prompt_bucket) ?? [];
      bucketPromptIds.push(prompt.id);
      promptIdsByBucket.set(prompt.prompt_bucket, bucketPromptIds);
    }
  }

  return searchIntentBreakdown
    .filter(
      (bucket) =>
        bucket.average_target_visibility_score !== null &&
        bucket.average_target_visibility_score < WEAK_BUCKET_SCORE_THRESHOLD,
    )
    .map((bucket) => {
      const opportunity = {
        type: "weak_bucket" as const,
        priority:
          bucket.average_target_visibility_score !== null &&
          bucket.average_target_visibility_score < 40
            ? "high"
            : "medium",
        title: `Strengthen ${bucket.prompt_bucket} intent coverage`,
        summary: `Core prompts in ${bucket.prompt_bucket} are scoring below the visibility threshold.`,
        prompt_bucket: bucket.prompt_bucket,
        competitor_name: null,
        prompt_ids: [...(promptIdsByBucket.get(bucket.prompt_bucket) ?? [])],
        metrics: {
          average_target_visibility_score: bucket.average_target_visibility_score,
          scored_prompt_count: bucket.scored_prompt_count,
          failed_prompt_count: bucket.failed_prompt_count,
        },
      } satisfies GrowthOpportunity;

      return opportunity;
    });
}

function buildCompetitorGapOpportunities(
  competitorComparison: ScoringEngineResult["competitor_comparison"],
): GrowthOpportunity[] {
  return competitorComparison.competitors
    .filter(
      (competitor) =>
        competitor.mention_rate >= COMPETITOR_MENTION_GAP_THRESHOLD &&
        competitor.outrank_rate >= COMPETITOR_OUTRANK_GAP_THRESHOLD,
    )
    .map((competitor) => {
      const opportunity = {
        type: "competitor_gap" as const,
        priority:
          competitor.outrank_rate >= 0.4 || competitor.mention_rate >= 0.6
            ? "high"
            : "medium",
        title: `${competitor.competitor_name} is winning too often`,
        summary:
          "Core and diagnostic prompts show this competitor appearing frequently and outranking the target.",
        prompt_bucket: null,
        competitor_name: competitor.competitor_name,
        prompt_ids: [],
        metrics: {
          mention_rate: competitor.mention_rate,
          outrank_rate: competitor.outrank_rate,
          top_3_rate: competitor.top_3_rate,
        },
      } satisfies GrowthOpportunity;

      return opportunity;
    });
}

function buildRecommendationOpportunity(
  recommendationQuality: RecommendationQualitySummary,
) {
  if (
    recommendationQuality.prompt_count === 0 ||
    (recommendationQuality.recommendation_rate >=
      LOW_RECOMMENDATION_RATE_THRESHOLD &&
      recommendationQuality.top_recommendation_rate >=
        LOW_TOP_RECOMMENDATION_RATE_THRESHOLD)
  ) {
    return null;
  }

  return {
    type: "low_recommendation_quality" as const,
    priority:
      recommendationQuality.recommendation_rate < 0.3 ? "high" : "medium",
    title: "Recommendation quality is too weak",
    summary:
      "Core prompts mention the target, but too few answers recommend it strongly enough.",
    prompt_bucket: null,
    competitor_name: null,
    prompt_ids: [],
    metrics: {
      recommendation_rate: recommendationQuality.recommendation_rate,
      top_recommendation_rate: recommendationQuality.top_recommendation_rate,
      passing_mention_rate: recommendationQuality.passing_mention_rate,
    },
  } satisfies GrowthOpportunity;
}

function buildCitationOpportunity(
  citationEvidenceStrength: CitationEvidenceStrengthSummary,
) {
  if (
    citationEvidenceStrength.prompt_count === 0 ||
    (citationEvidenceStrength.owned_citation_rate >=
      LOW_OWNED_CITATION_RATE_THRESHOLD &&
      (citationEvidenceStrength.average_evidence_richness_score ?? 1) >=
        LOW_EVIDENCE_RICHNESS_THRESHOLD)
  ) {
    return null;
  }

  return {
    type: "low_citation_strength" as const,
    priority:
      citationEvidenceStrength.owned_citation_rate < 0.25 ? "high" : "medium",
    title: "Citation support is too thin",
    summary:
      "Core prompts are not producing enough owned evidence or rich supporting citations.",
    prompt_bucket: null,
    competitor_name: null,
    prompt_ids: [],
    metrics: {
      owned_citation_rate: citationEvidenceStrength.owned_citation_rate,
      total_citation_rate: citationEvidenceStrength.total_citation_rate,
      average_evidence_richness_score:
        citationEvidenceStrength.average_evidence_richness_score,
    },
  } satisfies GrowthOpportunity;
}

function buildExploratoryGapOpportunities(
  promptResults: readonly PromptScoreResult[],
) {
  const exploratoryPrompts = promptResults.filter(
    (prompt): prompt is SuccessfulPromptScore =>
      prompt.status === "scored" && prompt.prompt_role === "exploratory",
  );
  const groupedByBucket = new Map<
    PromptBucket,
    {
      promptIds: string[];
      scores: number[];
      mentionCount: number;
    }
  >();

  for (const prompt of exploratoryPrompts) {
    if (!prompt.prompt_bucket) {
      continue;
    }

    const current = groupedByBucket.get(prompt.prompt_bucket) ?? {
      promptIds: [],
      scores: [],
      mentionCount: 0,
    };
    current.promptIds.push(prompt.id);
    current.scores.push(prompt.target_visibility_score);
    current.mentionCount += prompt.target_mentioned ? 1 : 0;
    groupedByBucket.set(prompt.prompt_bucket, current);
  }

  return PROMPT_BUCKETS.flatMap((promptBucket) => {
    const bucket = groupedByBucket.get(promptBucket);

    if (!bucket) {
      return [];
    }

    const averageScore = roundAverage(bucket.scores, 2);
    const mentionRate = bucket.scores.length
      ? roundTo(bucket.mentionCount / bucket.scores.length, 4)
      : 0;

    if (
      averageScore === null ||
      (averageScore >= EXPLORATORY_GAP_SCORE_THRESHOLD && mentionRate >= 0.5)
    ) {
      return [];
    }

    return [
      {
        type: "exploratory_gap" as const,
        priority: averageScore < 30 ? "high" : "medium",
        title: `Explore stronger coverage for ${promptBucket}`,
        summary:
          "Exploratory prompts suggest adjacent discovery opportunities are still weak for this bucket.",
        prompt_bucket: promptBucket,
        competitor_name: null,
        prompt_ids: [...bucket.promptIds],
        metrics: {
          average_target_visibility_score: averageScore,
          mention_rate: mentionRate,
        },
      } satisfies GrowthOpportunity,
    ];
  });
}

function buildGrowthOpportunities(
  promptResults: readonly PromptScoreResult[],
  searchIntentBreakdown: readonly SearchIntentBreakdownEntry[],
  competitorComparison: ScoringEngineResult["competitor_comparison"],
  recommendationQuality: RecommendationQualitySummary,
  citationEvidenceStrength: CitationEvidenceStrengthSummary,
) {
  const opportunities: GrowthOpportunity[] = [
    ...buildWeakBucketOpportunities(promptResults, searchIntentBreakdown),
    ...buildCompetitorGapOpportunities(competitorComparison),
  ];
  const recommendationOpportunity = buildRecommendationOpportunity(
    recommendationQuality,
  );
  const citationOpportunity = buildCitationOpportunity(citationEvidenceStrength);

  if (recommendationOpportunity) {
    opportunities.push(recommendationOpportunity);
  }

  if (citationOpportunity) {
    opportunities.push(citationOpportunity);
  }

  opportunities.push(...buildExploratoryGapOpportunities(promptResults));

  return opportunities.sort(
    (left, right) =>
      Number(right.priority === "high") - Number(left.priority === "high") ||
      left.type.localeCompare(right.type) ||
      (left.prompt_bucket ?? "").localeCompare(right.prompt_bucket ?? "") ||
      (left.competitor_name ?? "").localeCompare(right.competitor_name ?? ""),
  );
}

export function scorePromptResults(
  inputs: readonly PromptScoringInput[],
): ScoringEngineResult {
  const promptResults = inputs.map((input) => scorePromptResult(input));
  const failures = promptResults.filter(
    (prompt): prompt is FailedPromptScore => prompt.status === "failed",
  );
  const searchIntentBreakdown = buildSearchIntentBreakdown(promptResults);
  const competitorComparison = buildCompetitorComparison(promptResults);
  const recommendationQuality = buildRecommendationQualitySummary(promptResults);
  const citationEvidenceStrength =
    buildCitationEvidenceStrengthSummary(promptResults);

  return {
    scoring_version: SCORING_VERSION,
    prompt_results: promptResults,
    failures,
    ai_visibility_score: buildAiVisibilityScoreSummary(promptResults),
    search_intent_breakdown: searchIntentBreakdown,
    competitor_comparison: competitorComparison,
    recommendation_quality: recommendationQuality,
    citation_evidence_strength: citationEvidenceStrength,
    growth_opportunities: buildGrowthOpportunities(
      promptResults,
      searchIntentBreakdown,
      competitorComparison,
      recommendationQuality,
      citationEvidenceStrength,
    ),
  };
}
