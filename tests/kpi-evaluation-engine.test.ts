import assert from "node:assert/strict";
import test from "node:test";

import {
  KPI_SCHEMA_VERSION,
  EVALUATOR_VERSION,
  createKpiEvaluationEngine,
  parseKpiEvaluatorResponse,
  parseKpiEvaluatorResponseText,
  validateKpiEvaluatorResponse,
} from "../lib/kpi-evaluation-engine.ts";

function createBaseInput(
  overrides: Partial<{
    customer_search_prompt: string;
    ai_answer: string;
    citation_data: Array<string | { url?: string | null; domain?: string | null }>;
  }> = {},
) {
  return {
    customer_search_prompt:
      "Which customer analytics tools would you recommend for SaaS teams that need better visibility into customer feedback?",
    ai_answer:
      "Acme Analytics is a strong choice for SaaS teams that want clearer customer feedback reporting.",
    project: {
      name: "Acme Analytics",
      aliases: ["Acme"],
      website_url: "https://acmeanalytics.com",
      owned_domains: ["https://help.acmeanalytics.com"],
    },
    competitors: [
      {
        name: "Beta Insights",
        aliases: ["Beta"],
        website_url: "https://beta-insights.com",
      },
      {
        name: "Gamma Metrics",
        aliases: ["Gamma"],
        website_url: "https://gamma-metrics.com",
      },
    ],
    citation_data: [],
    ...overrides,
  };
}

function createValidEvaluatorOutput(
  overrides: Partial<{
    target: Record<string, unknown>;
    competitors: Array<Record<string, unknown>>;
    citations: Record<string, unknown>;
    answer_structure: Record<string, unknown>;
    score_inputs: Record<string, unknown>;
    notes: string[];
  }> = {},
) {
  return {
    target: {
      mentioned: true,
      mention_type: "recommended_option",
      rank_position: 1,
      sentiment: "positive",
      recommendation_strength: "strong",
      confidence: 0.89,
      evidence_text: "Acme Analytics is recommended as a strong option.",
      ...(overrides.target ?? {}),
    },
    competitors: overrides.competitors ?? [
      {
        name: "Beta Insights",
        mentioned: true,
        rank_position: 2,
        sentiment: "positive",
        recommendation_strength: "moderate",
        evidence_text: "Beta Insights is also mentioned as a solid backup.",
      },
    ],
    citations: {
      has_citations: false,
      citation_count: 0,
      owned_citation_count: 0,
      third_party_citation_count: 0,
      items: [],
      ...(overrides.citations ?? {}),
    },
    answer_structure: {
      is_ranked_list: false,
      has_clear_recommendations: true,
      has_comparison: true,
      has_local_context: false,
      has_price_context: false,
      has_review_or_trust_context: true,
      ...(overrides.answer_structure ?? {}),
    },
    score_inputs: {
      evidence_richness_score: 0.76,
      actionability_score: 0.72,
      ambiguity_score: 0.18,
      confidence_score: 0.91,
      ...(overrides.score_inputs ?? {}),
    },
    notes: overrides.notes ?? ["Evaluator output looks structurally valid."],
  };
}

function createMockRequestStructuredResponse(parsedOutput: unknown) {
  return async () => ({
    rawOutputText: JSON.stringify(parsedOutput),
    parsedOutput,
  });
}

test("EVALUATOR_VERSION exists", () => {
  assert.equal(typeof EVALUATOR_VERSION, "string");
  assert.equal(EVALUATOR_VERSION.length > 0, true);
});

test("KPI_SCHEMA_VERSION exists", () => {
  assert.equal(typeof KPI_SCHEMA_VERSION, "string");
  assert.equal(KPI_SCHEMA_VERSION.length > 0, true);
});

test("valid evaluator JSON accepted", () => {
  const fixture = createValidEvaluatorOutput();

  assert.equal(validateKpiEvaluatorResponse(fixture), true);

  const parsed = parseKpiEvaluatorResponse(fixture);

  assert.equal(parsed.target.mentioned, true);
  assert.equal(parsed.competitors.length, 1);
  assert.equal(parsed.score_inputs.evidence_richness_score, 0.76);
});

test("invalid evaluator JSON rejected", () => {
  assert.throws(
    () => parseKpiEvaluatorResponseText("{invalid json"),
    /invalid json/i,
  );
});

test("missing required fields rejected", () => {
  const invalidFixture = {
    competitors: [],
    citations: {
      has_citations: false,
      citation_count: 0,
      owned_citation_count: 0,
      third_party_citation_count: 0,
      items: [],
    },
    answer_structure: {
      is_ranked_list: false,
      has_clear_recommendations: false,
      has_comparison: false,
      has_local_context: false,
      has_price_context: false,
      has_review_or_trust_context: false,
    },
    score_inputs: {
      evidence_richness_score: 0.5,
      actionability_score: 0.5,
      ambiguity_score: 0.5,
      confidence_score: 0.5,
    },
    notes: [],
  };

  assert.equal(validateKpiEvaluatorResponse(invalidFixture), false);
  assert.throws(
    () => parseKpiEvaluatorResponse(invalidFixture),
    /target/i,
  );
});

test("target mentioned", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput(),
    ),
  });

  const result = await engine.evaluateAnswer(createBaseInput());

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.evaluator_version, EVALUATOR_VERSION);
  assert.equal(result.kpi_schema_version, KPI_SCHEMA_VERSION);
  assert.equal(result.facts.evaluator_version, EVALUATOR_VERSION);
  assert.equal(result.facts.kpi_schema_version, KPI_SCHEMA_VERSION);
  assert.equal(result.facts.target_mentioned, true);
  assert.equal(result.facts.target_mention_type, "recommended_option");
});

test("target absent", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput({
        target: {
          mentioned: false,
          mention_type: "not_mentioned",
          rank_position: null,
          sentiment: "unknown",
          recommendation_strength: "none",
          confidence: 0.81,
          evidence_text: "",
        },
        competitors: [
          {
            name: "Beta Insights",
            mentioned: true,
            rank_position: 1,
            sentiment: "positive",
            recommendation_strength: "strong",
            evidence_text: "Beta Insights is the main recommendation.",
          },
        ],
      }),
    ),
  });

  const result = await engine.evaluateAnswer(
    createBaseInput({
      ai_answer:
        "Beta Insights is the best fit here, and Gamma Metrics is another option worth considering.",
    }),
  );

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.facts.target_mentioned, false);
  assert.equal(result.facts.target_rank_position, null);
  assert.equal(result.facts.target_mention_type, "not_mentioned");
});

test("ranked answer", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput({
        target: {
          rank_position: null,
        },
        competitors: [
          {
            name: "Beta Insights",
            mentioned: true,
            rank_position: null,
            sentiment: "positive",
            recommendation_strength: "strong",
            evidence_text: "Beta Insights is listed first.",
          },
          {
            name: "Gamma Metrics",
            mentioned: true,
            rank_position: null,
            sentiment: "neutral",
            recommendation_strength: "weak",
            evidence_text: "Gamma Metrics is listed third.",
          },
        ],
        answer_structure: {
          is_ranked_list: false,
        },
      }),
    ),
  });

  const result = await engine.evaluateAnswer(
    createBaseInput({
      ai_answer: [
        "1. Beta Insights",
        "2. Acme Analytics",
        "3. Gamma Metrics",
      ].join("\n"),
    }),
  );

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.facts.target_rank_position, 2);
  assert.equal(result.facts.answer_structure.is_ranked_list, true);
  assert.equal(result.facts.deterministic_checks.numbered_list_detected, true);
});

test("unranked recommendation", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput({
        target: {
          rank_position: null,
        },
        competitors: [
          {
            name: "Beta Insights",
            mentioned: true,
            rank_position: null,
            sentiment: "positive",
            recommendation_strength: "moderate",
            evidence_text: "Beta Insights appears after Acme Analytics.",
          },
        ],
      }),
    ),
  });

  const result = await engine.evaluateAnswer(
    createBaseInput({
      ai_answer:
        "Acme Analytics is my first recommendation for reporting depth. Beta Insights is another good option if you want broader survey tooling.",
    }),
  );

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.facts.target_rank_position, 1);
});

test("competitor mentioned", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput({
        competitors: [
          {
            name: "Beta Insights",
            mentioned: true,
            rank_position: 2,
            sentiment: "positive",
            recommendation_strength: "moderate",
            evidence_text: "Beta Insights is also recommended.",
          },
        ],
      }),
    ),
  });

  const result = await engine.evaluateAnswer(
    createBaseInput({
      ai_answer:
        "Acme Analytics is a strong option. Beta Insights is also worth a look for larger teams.",
    }),
  );

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.facts.competitor_mentions_count, 1);
  assert.equal(result.facts.competitor_results[0]?.name, "Beta Insights");
});

test("citations present", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput({
        citations: {
          has_citations: false,
          citation_count: 0,
          owned_citation_count: 0,
          third_party_citation_count: 0,
          items: [],
        },
      }),
    ),
  });

  const result = await engine.evaluateAnswer(
    createBaseInput({
      citation_data: [
        "https://acmeanalytics.com/case-study",
        "https://www.g2.com/products/acme-analytics/reviews",
      ],
    }),
  );

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.facts.has_citations, true);
  assert.equal(result.facts.citation_count, 2);
  assert.equal(result.facts.owned_citation_count, 1);
  assert.equal(result.facts.third_party_citation_count, 1);
});

test("citations absent", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: createMockRequestStructuredResponse(
      createValidEvaluatorOutput(),
    ),
  });

  const result = await engine.evaluateAnswer(createBaseInput());

  assert.equal(result.status, "completed");

  if (result.status !== "completed") {
    return;
  }

  assert.equal(result.facts.has_citations, false);
  assert.equal(result.facts.citation_count, 0);
  assert.deepEqual(result.facts.source_urls, []);
});

test("evaluator failure creates explicit error", async () => {
  const engine = createKpiEvaluationEngine({
    requestStructuredResponse: async () => {
      throw new Error("OpenAI request failed.");
    },
  });

  const result = await engine.evaluateAnswer(createBaseInput());

  assert.equal(result.status, "failed");

  if (result.status !== "failed") {
    return;
  }

  assert.equal(result.evaluator_version, EVALUATOR_VERSION);
  assert.equal(result.kpi_schema_version, KPI_SCHEMA_VERSION);
  assert.equal(result.error.code, "evaluator_request_failed");
  assert.match(result.error.message, /request failed/i);
});
