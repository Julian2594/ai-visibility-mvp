import assert from "node:assert/strict";
import test from "node:test";

import {
  recommendExploratoryCoverage,
  recommendPromptOptimization,
  runPromptOptimizer,
} from "../lib/prompt-optimizer.ts";
import { validatePromptOptimizerRecommendation } from "../lib/prompt-v3-domain.ts";

function createSnapshot(
  overrides: Partial<Parameters<typeof recommendPromptOptimization>[0]> = {},
) {
  return {
    prompt_library_id: "prompt-library-1",
    prompt_bucket: "comparison" as const,
    sector_key: "customer-feedback",
    risk_flags: [],
    is_core: false,
    is_active: true,
    current_core_prompt_set_version: "core_v1" as const,
    times_used: 12,
    quality_score: 0.68,
    stability_score: 0.62,
    relevance_score: 0.7,
    ...overrides,
  };
}

test("needs_more_data recommendation is returned for small samples", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 9,
      quality_score: 0.91,
      stability_score: 0.9,
      relevance_score: 0.92,
    }),
  );

  assert.equal(result.recommendation.action, "needs_more_data");
  assert.equal(validatePromptOptimizerRecommendation(result.recommendation), true);
  assert.match(result.recommendation.reason, /9 uses/i);
  assert.match(result.recommendation.reason, /10-use minimum/i);
});

test("promote_to_diagnostic recommendation is returned when thresholds are met", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 14,
      quality_score: 0.74,
      stability_score: 0.68,
    }),
  );

  assert.equal(result.recommendation.action, "promote_to_diagnostic");
  assert.equal(result.recommendation.recommended_prompt_set_key, "diagnostic");
  assert.equal(validatePromptOptimizerRecommendation(result.recommendation), true);
  assert.match(result.recommendation.reason, /quality_score 0.74/i);
  assert.match(result.recommendation.reason, /stability_score 0.68/i);
});

test("consider_for_next_core_version recommendation is returned when next-core thresholds are met", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 24,
      quality_score: 0.82,
      stability_score: 0.78,
      relevance_score: 0.81,
    }),
  );

  assert.equal(result.recommendation.action, "consider_for_next_core_version");
  assert.equal(result.recommendation.recommended_prompt_set_key, "core");
  assert.equal(result.governance.requires_new_core_prompt_set_version, true);
  assert.equal(validatePromptOptimizerRecommendation(result.recommendation), true);
  assert.match(result.recommendation.notes ?? "", /admin review/i);
});

test("archive recommendation is returned for weak prompts with enough usage", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 15,
      quality_score: 0.44,
      stability_score: 0.58,
    }),
  );

  assert.equal(result.recommendation.action, "archive");
  assert.equal(validatePromptOptimizerRecommendation(result.recommendation), true);
  assert.match(result.recommendation.reason, /quality_score 0.44/i);
  assert.match(result.recommendation.reason, /archive threshold/i);
});

test("keep_active recommendation is returned when no other threshold matches", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 16,
      quality_score: 0.61,
      stability_score: 0.61,
      relevance_score: 0.67,
    }),
  );

  assert.equal(result.recommendation.action, "keep_active");
  assert.equal(validatePromptOptimizerRecommendation(result.recommendation), true);
  assert.match(result.recommendation.reason, /does not meet/i);
});

test("generate_more_exploratory_candidates recommendation is returned for poor coverage", () => {
  const recommendations = recommendExploratoryCoverage({
    prompts: [
      {
        prompt_library_id: "prompt-library-1",
        prompt_bucket: "best_options",
        sector_key: "customer-feedback",
        is_active: true,
        times_used: 18,
      },
    ],
    expected_buckets: ["comparison"],
    expected_sectors: ["customer-feedback"],
    minimum_active_prompts_per_bucket: 1,
    minimum_active_prompts_per_sector_bucket: 1,
    minimum_times_used_per_bucket: 10,
    minimum_times_used_per_sector_bucket: 10,
  });
  const sectorGap = recommendations.find(
    (recommendation) => recommendation.scope === "sector_bucket",
  );

  assert.ok(sectorGap);
  assert.equal(
    sectorGap.recommendation.action,
    "generate_more_exploratory_candidates",
  );
  assert.equal(
    sectorGap.recommendation.recommended_prompt_set_key,
    "exploratory",
  );
  assert.equal(
    validatePromptOptimizerRecommendation(sectorGap.recommendation),
    true,
  );
  assert.match(sectorGap.recommendation.reason, /coverage/i);
});

test("optimizer never auto-promotes into core", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 30,
      quality_score: 0.88,
      stability_score: 0.82,
      relevance_score: 0.86,
    }),
  );

  assert.equal(result.recommendation.action, "consider_for_next_core_version");
  assert.equal(result.governance.auto_promote_to_core, false);
  assert.equal(result.governance.requires_explicit_admin_review, true);
  assert.match(result.recommendation.notes ?? "", /core_v2/i);
  assert.doesNotMatch(result.recommendation.action, /promote_to_core/i);
});

test("recommendation includes a concrete explanation for the chosen action", () => {
  const result = recommendPromptOptimization(
    createSnapshot({
      times_used: 15,
      quality_score: 0.44,
      stability_score: 0.58,
    }),
  );

  assert.equal(result.explanation.length > 0, true);
  assert.equal(
    result.explanation.some((entry) => entry.includes("quality_score 0.44")),
    true,
  );
  assert.equal(
    result.explanation.some((entry) => entry.includes("times_used 15")),
    true,
  );
});

test("runPromptOptimizer returns prompt and coverage recommendations together", () => {
  const result = runPromptOptimizer({
    prompts: [
      createSnapshot({
        prompt_library_id: "prompt-library-b",
        times_used: 9,
      }),
      createSnapshot({
        prompt_library_id: "prompt-library-a",
        times_used: 24,
        quality_score: 0.82,
        stability_score: 0.78,
        relevance_score: 0.81,
      }),
    ],
    coverage: {
      expected_buckets: ["comparison"],
      expected_sectors: ["customer-feedback"],
      minimum_active_prompts_per_bucket: 3,
      minimum_active_prompts_per_sector_bucket: 3,
      minimum_times_used_per_bucket: 40,
      minimum_times_used_per_sector_bucket: 40,
    },
  });

  assert.equal(result.prompt_recommendations.length, 2);
  assert.equal(result.coverage_recommendations.length > 0, true);
  assert.deepEqual(
    result.prompt_recommendations.map((recommendation) => recommendation.prompt_library_id),
    ["prompt-library-a", "prompt-library-b"],
  );
});

