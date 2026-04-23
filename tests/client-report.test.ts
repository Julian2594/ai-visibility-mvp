import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildClientReport,
  normalizeRunSummary,
} from "../lib/analysis-results.ts";
import {
  CLIENT_REPORT_METHODOLOGY_NOTE,
  CLIENT_REPORT_SECTION_TITLES,
  FORBIDDEN_CLIENT_REPORT_LABELS,
  FORBIDDEN_CLIENT_REPORT_TERMS,
} from "../lib/reporting-taxonomy.ts";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function createSummaryJson() {
  return {
    mode: "web_assisted",
    rule_version: "website-v3",
    prompt_count: 10,
    completed_count: 10,
    failed_count: 0,
    mention_rate: 0.6,
    average_rank: 2.4,
    citation_rate: 0.4,
    competitor_share: 1.1,
    visibility_score: 61,
    v3_score_breakdown: {
      scoring_version: "visibility-scoring-v1",
      ai_visibility_score: {
        score: 61,
        eligible_prompt_count: 8,
        scored_prompt_count: 8,
        failed_prompt_count: 0,
        excluded_prompt_count: 2,
      },
      search_intent_breakdown: [
        {
          prompt_bucket: "best_options",
          average_target_visibility_score: 72,
          prompt_count: 2,
          scored_prompt_count: 2,
          failed_prompt_count: 0,
        },
        {
          prompt_bucket: "urgent_need",
          average_target_visibility_score: 32,
          prompt_count: 2,
          scored_prompt_count: 2,
          failed_prompt_count: 0,
        },
      ],
      competitor_comparison: {
        prompt_count: 4,
        scored_prompt_count: 4,
        failed_prompt_count: 0,
        competitors: [
          {
            competitor_name: "Big Rival",
            prompt_count: 3,
            mention_rate: 0.8,
            average_rank: 1.7,
            outrank_rate: 0.5,
            top_3_rate: 0.75,
            recommendation_rate: 0.7,
          },
        ],
      },
      recommendation_quality: {
        prompt_count: 4,
        scored_prompt_count: 4,
        failed_prompt_count: 0,
        mention_rate: 0.6,
        recommendation_rate: 0.4,
        top_3_rate: 0.3,
        top_recommendation_rate: 0.1,
        passing_mention_rate: 0.2,
      },
      citation_evidence_strength: {
        prompt_count: 4,
        scored_prompt_count: 4,
        failed_prompt_count: 0,
        owned_citation_rate: 0.3,
        third_party_citation_rate: 0.7,
        total_citation_rate: 0.8,
        average_evidence_richness_score: 0.5,
      },
      growth_opportunities: [
        {
          type: "weak_bucket",
          priority: "high",
          title: "Strengthen urgent_need intent coverage",
          summary: "Urgent searches are too weak.",
          prompt_bucket: "urgent_need",
          competitor_name: null,
          prompt_ids: [],
          metrics: {},
        },
        {
          type: "low_citation_strength",
          priority: "medium",
          title: "Citation support is too thin",
          summary: "Citation support is too thin.",
          prompt_bucket: null,
          competitor_name: null,
          prompt_ids: [],
          metrics: {},
        },
      ],
      score_scope: "core_only",
    },
  };
}

test("client report exposes the six approved sections in order", () => {
  const report = buildClientReport({
    summary: normalizeRunSummary(createSummaryJson()),
    methodology: {
      corePromptSetVersion: "core_v1",
      evaluatorVersion: "kpi-evaluator-v2",
      kpiSchemaVersion: "analysis_item_result_v1",
    },
  });

  assert.deepEqual([...report.sections], [...CLIENT_REPORT_SECTION_TITLES]);
  assert.equal(report.aiVisibilityScore.title, "AI Visibility Score");
  assert.equal(report.aiVisibilityScore.score, 61);
  assert.equal(report.searchIntentBreakdown.length, 8);
  assert.equal(report.searchIntentBreakdown[0]?.label, "Best options");
});

test("client report methodology details use client-safe wording", () => {
  const report = buildClientReport({
    summary: normalizeRunSummary(createSummaryJson()),
    methodology: {
      corePromptSetVersion: "core_v1",
      evaluatorVersion: "kpi-evaluator-v2",
      kpiSchemaVersion: "analysis_item_result_v1",
    },
  });

  assert.equal(report.methodology.note, CLIENT_REPORT_METHODOLOGY_NOTE);
  assert.deepEqual(report.methodology.details, [
    {
      label: "Core prompt set version",
      value: "core_v1",
    },
    {
      label: "Evaluator version",
      value: "kpi-evaluator-v2",
    },
    {
      label: "KPI schema version",
      value: "analysis_item_result_v1",
    },
  ]);
});

test("supporting insights can change without changing the main AI Visibility Score", () => {
  const baseline = buildClientReport({
    summary: normalizeRunSummary(createSummaryJson()),
  });
  const changedSummary = createSummaryJson();
  changedSummary.v3_score_breakdown.search_intent_breakdown = [
    {
      prompt_bucket: "comparison",
      average_target_visibility_score: 18,
      prompt_count: 3,
      scored_prompt_count: 3,
      failed_prompt_count: 0,
    },
  ];
  changedSummary.v3_score_breakdown.growth_opportunities = [
    {
      type: "weak_bucket",
      priority: "high",
      title: "Strengthen comparison intent coverage",
      summary: "Comparison searches are too weak.",
      prompt_bucket: "comparison",
      competitor_name: null,
      prompt_ids: [],
      metrics: {},
    },
  ];

  const changed = buildClientReport({
    summary: normalizeRunSummary(changedSummary),
  });

  assert.equal(baseline.aiVisibilityScore.score, changed.aiVisibilityScore.score);
  assert.notDeepEqual(
    baseline.searchIntentBreakdown.map((row) => row.visibilityScore),
    changed.searchIntentBreakdown.map((row) => row.visibilityScore),
  );
});

test("client-facing report files do not contain banned labels or internal prompt-system terms", () => {
  const clientFiles = [
    "app/(app)/dashboard/page.tsx",
    "app/(app)/projects/[id]/page.tsx",
    "app/(app)/runs/[id]/page.tsx",
    "components/dashboard/dashboard-v2-view.tsx",
    "components/projects/project-detail-client.tsx",
    "components/report/client-report-view.tsx",
  ];

  for (const relativePath of clientFiles) {
    const contents = readFileSync(path.join(workspaceRoot, relativePath), "utf8");

    for (const forbiddenLabel of FORBIDDEN_CLIENT_REPORT_LABELS) {
      assert.equal(
        contents.includes(forbiddenLabel),
        false,
        `${relativePath} should not contain ${forbiddenLabel}`,
      );
    }

    for (const forbiddenTerm of FORBIDDEN_CLIENT_REPORT_TERMS) {
      assert.equal(
        contents.includes(forbiddenTerm),
        false,
        `${relativePath} should not contain ${forbiddenTerm}`,
      );
    }
  }
});
