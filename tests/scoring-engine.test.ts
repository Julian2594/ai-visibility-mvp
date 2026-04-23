import assert from "node:assert/strict";
import test from "node:test";

import {
  SCORING_VERSION,
  calculateCitationScore,
  calculateRankScore,
  calculateRecommendationScore,
  calculateSentimentScore,
  scorePromptResult,
  scorePromptResults,
  type CompletedPromptScoringInput,
  type FailedPromptScoringInput,
} from "../lib/scoring-engine.ts";

function createCompletedPrompt(
  id: string,
  overrides: Partial<CompletedPromptScoringInput> = {},
): CompletedPromptScoringInput {
  return {
    id,
    prompt_role: "core",
    prompt_bucket: "best_options",
    counts_toward_visibility_score: true,
    status: "completed",
    target_mentioned: true,
    target_rank_position: 1,
    target_mention_type: "top_recommendation",
    recommendation_strength: "strong",
    target_sentiment: "positive",
    confidence_score: 1,
    owned_citation_count: 2,
    third_party_citation_count: 0,
    citation_count: 2,
    evidence_richness_score: 0.8,
    competitor_results: [],
    ...overrides,
  };
}

function createFailedPrompt(
  id: string,
  overrides: Partial<FailedPromptScoringInput> = {},
): FailedPromptScoringInput {
  return {
    id,
    prompt_role: "core",
    prompt_bucket: "best_options",
    counts_toward_visibility_score: true,
    status: "failed",
    error: {
      code: "invalid_evaluator_output",
      message: "Evaluator output could not be normalized.",
    },
    ...overrides,
  };
}

test("SCORING_VERSION exists", () => {
  assert.equal(typeof SCORING_VERSION, "string");
  assert.equal(SCORING_VERSION.length > 0, true);
  assert.equal(SCORING_VERSION, "visibility-scoring-v1");
});

test("rank score cases", () => {
  assert.equal(calculateRankScore(false, null), 0);
  assert.equal(calculateRankScore(true, 1), 1);
  assert.equal(calculateRankScore(true, 2), 0.85);
  assert.equal(calculateRankScore(true, 3), 0.7);
  assert.equal(calculateRankScore(true, 4), 0.55);
  assert.equal(calculateRankScore(true, 5), 0.4);
  assert.equal(calculateRankScore(true, 6), 0.25);
  assert.equal(calculateRankScore(true, 10), 0.25);
  assert.equal(calculateRankScore(true, 11), 0.2);
  assert.equal(calculateRankScore(true, null), 0.2);
});

test("recommendation score cases", () => {
  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
      mention_type: "top_recommendation",
    }),
    {
      score: 1,
      source: "mention_type",
      level: "top_recommendation",
      mention_type: "top_recommendation",
      recommendation_strength: null,
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
      mention_type: "recommended_option",
    }),
    {
      score: 0.75,
      source: "mention_type",
      level: "recommendation",
      mention_type: "recommended_option",
      recommendation_strength: null,
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
      mention_type: "passing_mention",
    }),
    {
      score: 0.3,
      source: "mention_type",
      level: "passing_mention",
      mention_type: "passing_mention",
      recommendation_strength: null,
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
      recommendation_strength: "strong",
    }),
    {
      score: 1,
      source: "recommendation_strength",
      level: "recommendation",
      mention_type: null,
      recommendation_strength: "strong",
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
      recommendation_strength: "moderate",
    }),
    {
      score: 0.7,
      source: "recommendation_strength",
      level: "recommendation",
      mention_type: null,
      recommendation_strength: "moderate",
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
      recommendation_strength: "weak",
    }),
    {
      score: 0.35,
      source: "recommendation_strength",
      level: "passing_mention",
      mention_type: null,
      recommendation_strength: "weak",
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: true,
    }),
    {
      score: 0.3,
      source: "mentioned_default",
      level: "passing_mention",
      mention_type: null,
      recommendation_strength: null,
    },
  );

  assert.deepEqual(
    calculateRecommendationScore({
      mentioned: false,
      mention_type: "top_recommendation",
      recommendation_strength: "strong",
    }),
    {
      score: 0,
      source: "not_mentioned",
      level: "not_mentioned",
      mention_type: "not_mentioned",
      recommendation_strength: "none",
    },
  );
});

test("sentiment score cases", () => {
  assert.equal(calculateSentimentScore("positive"), 1);
  assert.equal(calculateSentimentScore("neutral"), 0.6);
  assert.equal(calculateSentimentScore("mixed"), 0.4);
  assert.equal(calculateSentimentScore("negative"), 0.2);
  assert.equal(calculateSentimentScore("unknown"), 0.5);
  assert.equal(calculateSentimentScore(null), 0.5);
});

test("citation score cases", () => {
  assert.equal(calculateCitationScore(0), 0);
  assert.equal(calculateCitationScore(1), 0.5);
  assert.equal(calculateCitationScore(2), 1);
  assert.equal(calculateCitationScore(4), 1);
});

test("confidence handling", () => {
  const result = scorePromptResult(
    createCompletedPrompt("confidence-half", {
      confidence_score: 0.5,
    }),
  );

  assert.equal(result.status, "scored");

  if (result.status !== "scored") {
    return;
  }

  assert.equal(result.confidence_score, 0.5);
  assert.equal(result.target_visibility_score, 50);
});

test("per-prompt visibility formula", () => {
  const result = scorePromptResult(
    createCompletedPrompt("formula", {
      target_rank_position: 2,
      target_mention_type: "recommended_option",
      target_sentiment: "neutral",
      owned_citation_count: 1,
      citation_count: 1,
      confidence_score: 0.8,
    }),
  );

  assert.equal(result.status, "scored");

  if (result.status !== "scored") {
    return;
  }

  assert.deepEqual(result.score_components, {
    mention_score: 1,
    rank_score: 0.85,
    recommendation_score: 0.75,
    sentiment_score: 0.6,
    citation_score: 0.5,
    confidence_score: 0.8,
  });
  assert.equal(result.target_visibility_score, 68.8);
});

test("AI Visibility Score uses core prompts with counts_toward_visibility_score only", () => {
  const report = scorePromptResults([
    createCompletedPrompt("core-included", {
      confidence_score: 0.5,
    }),
    createCompletedPrompt("core-excluded", {
      counts_toward_visibility_score: false,
      confidence_score: 1,
    }),
    createCompletedPrompt("diagnostic", {
      prompt_role: "diagnostic",
      confidence_score: 1,
    }),
    createCompletedPrompt("exploratory", {
      prompt_role: "exploratory",
      confidence_score: 1,
    }),
  ]);

  assert.equal(report.ai_visibility_score.score, 50);
  assert.equal(report.ai_visibility_score.eligible_prompt_count, 1);
  assert.equal(report.ai_visibility_score.scored_prompt_count, 1);
  assert.equal(report.ai_visibility_score.excluded_prompt_count, 3);
});

test("diagnostic prompts are excluded from the main score", () => {
  const report = scorePromptResults([
    createCompletedPrompt("core", {
      confidence_score: 0.4,
    }),
    createCompletedPrompt("diagnostic", {
      prompt_role: "diagnostic",
      confidence_score: 1,
    }),
  ]);

  assert.equal(report.ai_visibility_score.score, 40);
});

test("exploratory prompts are excluded from the main score", () => {
  const report = scorePromptResults([
    createCompletedPrompt("core", {
      confidence_score: 0.4,
    }),
    createCompletedPrompt("exploratory", {
      prompt_role: "exploratory",
      confidence_score: 1,
    }),
  ]);

  assert.equal(report.ai_visibility_score.score, 40);
});

test("Search Intent Breakdown works", () => {
  const report = scorePromptResults([
    createCompletedPrompt("best-1", {
      prompt_bucket: "best_options",
      confidence_score: 1,
    }),
    createCompletedPrompt("best-2", {
      prompt_bucket: "best_options",
      confidence_score: 0.5,
    }),
    createCompletedPrompt("price", {
      prompt_bucket: "price_value",
      confidence_score: 0.2,
    }),
    createCompletedPrompt("diagnostic-price", {
      prompt_role: "diagnostic",
      prompt_bucket: "price_value",
      confidence_score: 1,
    }),
  ]);

  assert.deepEqual(report.search_intent_breakdown, [
    {
      prompt_bucket: "best_options",
      average_target_visibility_score: 75,
      prompt_count: 2,
      scored_prompt_count: 2,
      failed_prompt_count: 0,
    },
    {
      prompt_bucket: "price_value",
      average_target_visibility_score: 20,
      prompt_count: 1,
      scored_prompt_count: 1,
      failed_prompt_count: 0,
    },
  ]);
});

test("Recommendation Quality works", () => {
  const report = scorePromptResults([
    createCompletedPrompt("top", {
      target_mention_type: "top_recommendation",
      target_rank_position: 1,
    }),
    createCompletedPrompt("recommended", {
      target_mention_type: "recommended_option",
      target_rank_position: 2,
    }),
    createCompletedPrompt("passing", {
      target_mention_type: "passing_mention",
      target_rank_position: null,
      recommendation_strength: null,
      owned_citation_count: 0,
      citation_count: 0,
    }),
    createCompletedPrompt("absent", {
      target_mentioned: false,
      target_mention_type: "not_mentioned",
      target_rank_position: null,
      recommendation_strength: "none",
      owned_citation_count: 0,
      citation_count: 0,
    }),
  ]);

  assert.deepEqual(report.recommendation_quality, {
    prompt_count: 4,
    scored_prompt_count: 4,
    failed_prompt_count: 0,
    mention_rate: 0.75,
    recommendation_rate: 0.5,
    top_3_rate: 0.5,
    top_recommendation_rate: 0.25,
    passing_mention_rate: 0.25,
  });
});

test("Citation & Evidence Strength works", () => {
  const report = scorePromptResults([
    createCompletedPrompt("owned-and-third-party", {
      owned_citation_count: 1,
      third_party_citation_count: 1,
      citation_count: 2,
      evidence_richness_score: 0.8,
    }),
    createCompletedPrompt("third-party-only", {
      owned_citation_count: 0,
      third_party_citation_count: 2,
      citation_count: 2,
      evidence_richness_score: 0.4,
    }),
    createFailedPrompt("failed-core"),
  ]);

  assert.deepEqual(report.citation_evidence_strength, {
    prompt_count: 3,
    scored_prompt_count: 2,
    failed_prompt_count: 1,
    owned_citation_rate: 0.5,
    third_party_citation_rate: 1,
    total_citation_rate: 1,
    average_evidence_richness_score: 0.6,
  });
});

test("Growth Opportunities are generated from weak signals", () => {
  const report = scorePromptResults([
    createCompletedPrompt("core-price-gap", {
      prompt_bucket: "price_value",
      target_rank_position: null,
      target_mention_type: "passing_mention",
      recommendation_strength: null,
      target_sentiment: "neutral",
      confidence_score: 0.5,
      owned_citation_count: 0,
      third_party_citation_count: 0,
      citation_count: 0,
      evidence_richness_score: 0.2,
      competitor_results: [
        {
          name: "Big Rival",
          mentioned: true,
          rank_position: 1,
          recommendation_strength: "strong",
        },
      ],
    }),
    createCompletedPrompt("core-best-gap", {
      prompt_bucket: "best_options",
      target_mentioned: false,
      target_mention_type: "not_mentioned",
      target_rank_position: null,
      recommendation_strength: "none",
      owned_citation_count: 0,
      third_party_citation_count: 0,
      citation_count: 0,
      evidence_richness_score: 0.3,
      competitor_results: [
        {
          name: "Big Rival",
          mentioned: true,
          rank_position: 2,
          recommendation_strength: "strong",
        },
      ],
    }),
    createCompletedPrompt("diagnostic-rival-gap", {
      prompt_role: "diagnostic",
      prompt_bucket: "comparison",
      target_mentioned: false,
      target_mention_type: "not_mentioned",
      target_rank_position: null,
      recommendation_strength: "none",
      owned_citation_count: 0,
      third_party_citation_count: 0,
      citation_count: 0,
      evidence_richness_score: 0.2,
      competitor_results: [
        {
          name: "Big Rival",
          mentioned: true,
          rank_position: 1,
          recommendation_strength: "strong",
        },
      ],
    }),
    createCompletedPrompt("exploratory-gap", {
      prompt_role: "exploratory",
      prompt_bucket: "alternatives",
      target_mentioned: false,
      target_mention_type: "not_mentioned",
      target_rank_position: null,
      recommendation_strength: "none",
      owned_citation_count: 0,
      third_party_citation_count: 0,
      citation_count: 0,
      evidence_richness_score: 0.2,
    }),
  ]);

  const opportunityTypes = new Set(
    report.growth_opportunities.map((opportunity) => opportunity.type),
  );

  assert.equal(opportunityTypes.has("weak_bucket"), true);
  assert.equal(opportunityTypes.has("competitor_gap"), true);
  assert.equal(opportunityTypes.has("low_recommendation_quality"), true);
  assert.equal(opportunityTypes.has("low_citation_strength"), true);
  assert.equal(opportunityTypes.has("exploratory_gap"), true);
});

test("failed evaluator output is handled explicitly", () => {
  const report = scorePromptResults([
    createCompletedPrompt("scored-core"),
    createFailedPrompt("failed-core", {
      error: {
        code: "evaluator_request_failed",
        message: "The evaluator request timed out.",
      },
    }),
  ]);

  assert.equal(report.ai_visibility_score.score, 100);
  assert.equal(report.ai_visibility_score.eligible_prompt_count, 2);
  assert.equal(report.ai_visibility_score.scored_prompt_count, 1);
  assert.equal(report.ai_visibility_score.failed_prompt_count, 1);
  assert.equal(report.failures.length, 1);
  assert.deepEqual(report.failures[0], {
    id: "failed-core",
    prompt_role: "core",
    prompt_bucket: "best_options",
    counts_toward_visibility_score: true,
    is_main_score_eligible: true,
    status: "failed",
    error: {
      code: "evaluator_request_failed",
      message: "The evaluator request timed out.",
    },
  });
  assert.equal(report.recommendation_quality.prompt_count, 2);
  assert.equal(report.recommendation_quality.scored_prompt_count, 1);
  assert.equal(report.recommendation_quality.failed_prompt_count, 1);
  assert.equal(report.recommendation_quality.mention_rate, 1);
});
