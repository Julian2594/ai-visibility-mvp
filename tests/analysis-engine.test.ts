import assert from "node:assert/strict";
import test from "node:test";

import {
  EVALUATOR_VERSION,
  KPI_SCHEMA_VERSION,
  type KpiEvaluationResult,
} from "../lib/kpi-evaluation-engine.ts";
import { createPromptLibrary } from "../lib/prompt-library.ts";
import { prepareLegacyCoreV1ImportPlan } from "../lib/prompt-rule-loader.ts";
import { createPromptSetManager } from "../lib/prompt-set-manager.ts";
import { SCORING_VERSION } from "../lib/scoring-engine.ts";
import {
  runAnalysisForProject,
  type AnalysisOutput,
} from "../lib/analysis-engine.ts";
import type { GeneratedPrompt } from "../lib/prompt-engine.ts";
import type { CompetitorRecord, ProjectRecord } from "../lib/projects.ts";

type TableName =
  | "prompt_library"
  | "prompt_sets"
  | "prompt_set_items"
  | "analysis_runs"
  | "analysis_items"
  | "prompt_run_results";

type MockRow = Record<string, unknown>;
type MockDatabaseState = Record<TableName, MockRow[]>;
type QueryError = { message?: string } | null;

type QueryResult = {
  data: MockRow[] | MockRow | null;
  error: QueryError;
};

class MockSupabaseQueryBuilder implements PromiseLike<QueryResult> {
  private readonly state: MockDatabaseState;
  private readonly tableName: TableName;
  private readonly generateId: () => string;
  private operation: "select" | "insert" | "update" | "upsert" = "select";
  private filters: Array<
    | { kind: "eq"; column: string; value: unknown }
    | { kind: "in"; column: string; values: unknown[] }
  > = [];
  private orderBy:
    | {
        column: string;
        ascending: boolean;
      }
    | null = null;
  private selectedColumns = "*";
  private payload: MockRow[] | MockRow | null = null;
  private onConflict: string[] = [];
  private expectsSingle = false;
  private allowsNullSingle = false;

  constructor(
    state: MockDatabaseState,
    tableName: TableName,
    generateId: () => string,
  ) {
    this.state = state;
    this.tableName = tableName;
    this.generateId = generateId;
  }

  select(columns = "*") {
    this.selectedColumns = columns;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ kind: "eq", column, value });
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push({ kind: "in", column, values: [...values] });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderBy = {
      column,
      ascending: options?.ascending ?? true,
    };
    return this;
  }

  insert(payload: MockRow | MockRow[]) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: MockRow) {
    this.operation = "update";
    this.payload = payload;
    return this;
  }

  upsert(payload: MockRow | MockRow[], options?: { onConflict?: string }) {
    this.operation = "upsert";
    this.payload = payload;
    this.onConflict = options?.onConflict?.split(",").map((value) => value.trim()) ?? [];
    return this;
  }

  single() {
    this.expectsSingle = true;
    this.allowsNullSingle = false;
    return this;
  }

  maybeSingle() {
    this.expectsSingle = true;
    this.allowsNullSingle = true;
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?:
      | ((value: QueryResult) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }

  private applyFilters(rows: MockRow[]) {
    return rows.filter((row) =>
      this.filters.every((filter) => {
        const value = row[filter.column];

        if (filter.kind === "eq") {
          return value === filter.value;
        }

        return filter.values.includes(value);
      }),
    );
  }

  private applyProjection(rows: MockRow[]) {
    if (this.selectedColumns.trim() === "*") {
      return rows.map((row) => ({ ...row }));
    }

    const columns = this.selectedColumns
      .split(",")
      .map((column) => column.trim())
      .filter(Boolean);

    return rows.map((row) =>
      Object.fromEntries(columns.map((column) => [column, row[column]])),
    );
  }

  private sortRows(rows: MockRow[]) {
    if (!this.orderBy) {
      return rows;
    }

    const sortedRows = [...rows].sort((left, right) => {
      const leftValue = left[this.orderBy?.column];
      const rightValue = right[this.orderBy?.column];

      if (leftValue === rightValue) {
        return 0;
      }

      if (leftValue === undefined || leftValue === null) {
        return -1;
      }

      if (rightValue === undefined || rightValue === null) {
        return 1;
      }

      return String(leftValue).localeCompare(String(rightValue), undefined, {
        numeric: true,
      });
    });

    return this.orderBy.ascending ? sortedRows : sortedRows.reverse();
  }

  private ensureTimestamps(row: MockRow) {
    const timestamp = "2026-04-23T00:00:00.000Z";

    if (!row.created_at) {
      row.created_at = timestamp;
    }

    if (!row.updated_at && this.tableName !== "prompt_set_items") {
      row.updated_at = timestamp;
    }

    if (this.tableName === "analysis_runs" && !row.started_at) {
      row.started_at = timestamp;
    }

    return row;
  }

  private normalizePayloadRows() {
    const rows = Array.isArray(this.payload)
      ? this.payload
      : this.payload
        ? [this.payload]
        : [];

    return rows.map((row) => this.ensureTimestamps({ ...row }));
  }

  private projectSingleOrMany(rows: MockRow[]) {
    if (!this.expectsSingle) {
      return rows;
    }

    if (!rows.length) {
      return null;
    }

    return rows[0] ?? null;
  }

  private executeSelect() {
    const rows = this.projectSingleOrMany(
      this.applyProjection(this.sortRows(this.applyFilters(this.state[this.tableName]))),
    );

    return {
      data: rows,
      error: null,
    } satisfies QueryResult;
  }

  private executeInsert() {
    const rows = this.normalizePayloadRows().map((row) => {
      const nextRow = { ...row };

      if (!nextRow.id) {
        nextRow.id = this.generateId();
      }

      this.state[this.tableName].push(nextRow);
      return nextRow;
    });

    return {
      data: this.projectSingleOrMany(this.applyProjection(rows)),
      error: null,
    } satisfies QueryResult;
  }

  private executeUpdate() {
    const payload = (this.payload ?? {}) as MockRow;
    const matchedRows = this.applyFilters(this.state[this.tableName]).map((row) => {
      const nextRow = this.ensureTimestamps({
        ...row,
        ...payload,
        updated_at: "2026-04-23T00:00:00.000Z",
      });
      const index = this.state[this.tableName].findIndex(
        (candidate) => candidate.id === row.id,
      );

      this.state[this.tableName][index] = nextRow;
      return nextRow;
    });

    return {
      data: this.projectSingleOrMany(this.applyProjection(matchedRows)),
      error: null,
    } satisfies QueryResult;
  }

  private executeUpsert() {
    const rows = this.normalizePayloadRows();
    const upsertedRows: MockRow[] = [];

    for (const row of rows) {
      const existingIndex = this.state[this.tableName].findIndex((candidate) =>
        this.onConflict.every((column) => candidate[column] === row[column]),
      );

      if (existingIndex === -1) {
        const nextRow = { ...row };

        if (!nextRow.id) {
          nextRow.id = this.generateId();
        }

        this.state[this.tableName].push(nextRow);
        upsertedRows.push(nextRow);
        continue;
      }

      const existingRow = this.state[this.tableName][existingIndex];
      const nextRow = this.ensureTimestamps({
        ...existingRow,
        ...row,
      });

      this.state[this.tableName][existingIndex] = nextRow;
      upsertedRows.push(nextRow);
    }

    return {
      data: this.projectSingleOrMany(this.applyProjection(upsertedRows)),
      error: null,
    } satisfies QueryResult;
  }

  private async execute() {
    switch (this.operation) {
      case "insert":
        return this.executeInsert();
      case "update":
        return this.executeUpdate();
      case "upsert":
        return this.executeUpsert();
      default:
        return this.executeSelect();
    }
  }
}

function createMockSupabase(state: MockDatabaseState) {
  let nextId = 1000;

  return {
    from(tableName: string) {
      if (!Object.prototype.hasOwnProperty.call(state, tableName)) {
        state[tableName as TableName] = [];
      }

      return new MockSupabaseQueryBuilder(
        state,
        tableName as TableName,
        () => `mock-${nextId++}`,
      );
    },
  };
}

function createLegacyCoreV1State() {
  const plan = prepareLegacyCoreV1ImportPlan();
  const timestamp = "2026-04-23T00:00:00.000Z";
  const promptSetId = "prompt-set-core-v1";
  const promptLibraryRows = plan.promptLibrary.map((prompt, index) => ({
    id: `prompt-${index + 1}`,
    ...prompt,
    target_type: null,
    language_code: "en",
    locale: "en-SG",
    quality_score: null,
    relevance_score: null,
    discrimination_score: null,
    stability_score: null,
    evidence_richness_score: null,
    actionability_score: null,
    times_used: 0,
    last_used_at: null,
    risk_flags: [],
    supersedes_prompt_id: null,
    created_at: timestamp,
    updated_at: timestamp,
  }));
  const promptLibraryIdByHash = new Map(
    promptLibraryRows.map((prompt) => [prompt.prompt_hash, prompt.id]),
  );
  const promptSetRows = [
    {
      id: promptSetId,
      ...plan.promptSet,
      created_at: timestamp,
      updated_at: timestamp,
    },
  ];
  const promptSetItemRows = plan.promptSetItems.map((item, index) => ({
    id: `prompt-set-item-${index + 1}`,
    prompt_set_id: promptSetId,
    prompt_library_id: promptLibraryIdByHash.get(item.prompt_hash),
    role: item.role,
    prompt_bucket: item.prompt_bucket,
    counts_toward_visibility_score: item.counts_toward_visibility_score,
    weight: item.weight,
    sort_order: item.sort_order,
    created_at: timestamp,
  }));

  return {
    state: {
      prompt_library: promptLibraryRows,
      prompt_sets: promptSetRows,
      prompt_set_items: promptSetItemRows,
      analysis_runs: [],
      analysis_items: [],
      prompt_run_results: [],
    } satisfies MockDatabaseState,
  };
}

function createProject(): ProjectRecord {
  return {
    id: "project-1",
    target_type: "service",
    name: "Acme Analytics",
    website_url: "https://acmeanalytics.com",
    category: "customer analytics",
    market: "SaaS",
    country: "United States",
    description: "Customer analytics platform for SaaS teams",
    aliases: ["Acme"],
    created_at: "2026-04-20T00:00:00.000Z",
    updated_at: "2026-04-22T00:00:00.000Z",
  };
}

function createCompetitors(): CompetitorRecord[] {
  return [
    {
      id: "competitor-1",
      name: "Beta Insights",
      website_url: "https://beta-insights.com",
      aliases: ["Beta"],
      created_at: "2026-04-20T00:00:00.000Z",
      updated_at: "2026-04-22T00:00:00.000Z",
    },
  ];
}

function createAnalysisOutput(
  prompt: Pick<GeneratedPrompt, "prompt_key" | "prompt_text">,
  overrides: Partial<AnalysisOutput> = {},
) {
  return {
    rawOutputText: JSON.stringify({
      answer_text: `Acme Analytics is a strong option for ${prompt.prompt_key}.`,
    }),
    parsedOutput: {
      answer_text:
        overrides.answer_text ??
        `Acme Analytics is a strong option for ${prompt.prompt_key}.`,
      target_mentioned: overrides.target_mentioned ?? true,
      target_rank_position: overrides.target_rank_position ?? 1,
      mentioned_entities: overrides.mentioned_entities ?? [
        {
          name: "Acme Analytics",
          entity_type: "target",
          matched: true,
          rank_position: 1,
          snippet: null,
        },
      ],
      competitor_mentions: overrides.competitor_mentions ?? [
        {
          name: "Beta Insights",
          mentioned: true,
          rank_position: 2,
        },
      ],
      source_urls:
        overrides.source_urls ?? [`https://acmeanalytics.com/${prompt.prompt_key}`],
      confidence_notes: overrides.confidence_notes ?? "Clear recommendation.",
    } satisfies AnalysisOutput,
  };
}

function createKpiSuccess(
  prompt: Pick<GeneratedPrompt, "prompt_key">,
  overrides: Partial<{
    target_mentioned: boolean;
    target_rank_position: number | null;
    target_mention_type:
      | "not_mentioned"
      | "passing_mention"
      | "recommended_option"
      | "top_recommendation";
    recommendation_strength: "none" | "weak" | "moderate" | "strong";
    target_sentiment: "positive" | "neutral" | "mixed" | "negative" | "unknown";
    confidence_score: number;
    owned_citation_count: number;
    third_party_citation_count: number;
    citation_count: number;
    source_urls: string[];
  }> = {},
): Extract<KpiEvaluationResult, { status: "completed" }> {
  const sourceUrls =
    overrides.source_urls ?? [`https://acmeanalytics.com/${prompt.prompt_key}`];
  const ownedCitationCount = overrides.owned_citation_count ?? 1;
  const thirdPartyCitationCount = overrides.third_party_citation_count ?? 0;
  const citationCount =
    overrides.citation_count ?? ownedCitationCount + thirdPartyCitationCount;
  const targetRankPosition = Object.prototype.hasOwnProperty.call(
    overrides,
    "target_rank_position",
  )
    ? (overrides.target_rank_position ?? null)
    : 1;

  return {
    status: "completed",
    evaluator_version: EVALUATOR_VERSION,
    kpi_schema_version: KPI_SCHEMA_VERSION,
    raw_output_text: JSON.stringify({
      prompt_key: prompt.prompt_key,
      status: "completed",
    }),
    raw_evaluator_output: {
      target: {
        mentioned: overrides.target_mentioned ?? true,
      },
    } as never,
    facts: {
      schema_version: KPI_SCHEMA_VERSION,
      kpi_schema_version: KPI_SCHEMA_VERSION,
      evaluator_version: EVALUATOR_VERSION,
      target_mentioned: overrides.target_mentioned ?? true,
      target_mention_type: overrides.target_mention_type ?? "top_recommendation",
      target_rank_position: targetRankPosition,
      target_sentiment: overrides.target_sentiment ?? "positive",
      target_confidence: overrides.confidence_score ?? 1,
      recommendation_strength: overrides.recommendation_strength ?? "strong",
      target_evidence_text: "Acme Analytics appears first.",
      competitor_mentions_count: 1,
      competitor_results: [
        {
          name: "Beta Insights",
          mentioned: true,
          rank_position: 2,
          sentiment: "positive",
          recommendation_strength: "moderate",
          evidence_text: "Beta Insights is listed second.",
        },
      ],
      has_citations: citationCount > 0,
      owned_citation_count: ownedCitationCount,
      third_party_citation_count: thirdPartyCitationCount,
      citation_count: citationCount,
      source_urls: sourceUrls,
      citation_results: sourceUrls.map((url) => ({
        url,
        domain: "acmeanalytics.com",
        is_owned_by_target: true,
        supports_target: true,
        supports_competitor: false,
      })),
      answer_structure: {
        is_ranked_list: true,
        has_clear_recommendations: true,
        has_comparison: true,
        has_local_context: false,
        has_price_context: false,
        has_review_or_trust_context: true,
      },
      evidence_richness_score: 0.8,
      actionability_score: 0.7,
      ambiguity_score: 0.1,
      confidence_score: overrides.confidence_score ?? 1,
      notes: [],
      deterministic_checks: {
        target_name_present: true,
        matched_target_aliases: ["Acme"],
        target_domain_in_answer: true,
        target_domain_in_citations: true,
        numbered_list_detected: true,
        target_rank_position: targetRankPosition,
        known_competitor_mentions: [
          {
            name: "Beta Insights",
            mentioned: true,
            matched_terms: ["Beta Insights"],
            first_index: 12,
            rank_position: 2,
          },
        ],
        citation_count: citationCount,
        owned_citation_count: ownedCitationCount,
      },
    },
  };
}

function createGeneratedPrompt(
  promptKey: string,
  overrides: Partial<GeneratedPrompt> = {},
): GeneratedPrompt {
  return {
    prompt_key: promptKey,
    prompt_bucket: overrides.prompt_bucket ?? "best_options",
    prompt_text:
      overrides.prompt_text ?? `Which tools should I choose for ${promptKey}?`,
    topic_key: overrides.topic_key ?? promptKey,
    topic_label: overrides.topic_label ?? promptKey,
    persona_key: overrides.persona_key ?? "buyer",
    geo_scope: overrides.geo_scope ?? "country",
    intent_stage: overrides.intent_stage ?? "consideration",
    rule_version: overrides.rule_version ?? "manual-rule-v1",
    prompt_set_key: overrides.prompt_set_key ?? "core",
    prompt_set_version: overrides.prompt_set_version ?? "core_v1",
    prompt_role: overrides.prompt_role ?? "core",
    prompt_origin: overrides.prompt_origin ?? "legacy_rule_file",
    counts_toward_visibility_score:
      overrides.counts_toward_visibility_score ?? true,
    prompt_library_id: overrides.prompt_library_id ?? null,
    prompt_candidate_id: overrides.prompt_candidate_id ?? null,
    prompt_set_id: overrides.prompt_set_id ?? null,
    prompt_set_item_id: overrides.prompt_set_item_id ?? null,
  };
}

async function runWithMockState(options: {
  state?: MockDatabaseState;
  prompts?: GeneratedPrompt[];
  promptExecutionConfig?: {
    diagnostic?: {
      enabled?: boolean;
      setVersion?: `diagnostic_v${number}`;
      maxPrompts?: number;
    };
    exploratory?: {
      enabled?: boolean;
      setVersion?: `exploratory_v${number}`;
      maxPrompts?: number;
    };
    synchronousLatencyWarningPromptCount?: number;
  };
  analyzePrompt?: (
    project: ProjectRecord,
    competitors: CompetitorRecord[],
    prompt: GeneratedPrompt,
  ) => Promise<ReturnType<typeof createAnalysisOutput>>;
  evaluateKpiFacts?: (
    input: Record<string, unknown>,
  ) => Promise<KpiEvaluationResult>;
} = {}) {
  const state = options.state ?? createLegacyCoreV1State().state;
  const supabase = createMockSupabase(state);
  const project = createProject();
  const competitors = createCompetitors();
  const analyzePrompt =
    options.analyzePrompt ??
    (async (_project, _competitors, prompt) => createAnalysisOutput(prompt));
  const evaluateKpiFacts =
    options.evaluateKpiFacts ??
    (async (input) =>
      createKpiSuccess({
        prompt_key: String(input.customer_search_prompt ?? "core-prompt"),
      }));

  const run = await runAnalysisForProject({
    supabase: supabase as never,
    promptStorage: supabase as never,
    userId: "user-1",
    project,
    competitors,
    prompts: options.prompts,
    promptExecutionConfig: options.promptExecutionConfig,
    dependencies: {
      analyzePrompt,
      evaluateKpiFacts,
      now: () => "2026-04-23T00:00:00.000Z",
    },
  });

  return {
    state,
    run,
  };
}

async function seedSupportingPromptSet(
  state: MockDatabaseState,
  options: {
    setKey: "diagnostic" | "exploratory";
    promptHash: string;
    promptText: string;
    promptBucket: GeneratedPrompt["prompt_bucket"];
  },
) {
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const promptSetManager = createPromptSetManager(supabase as never);
  const prompt = await promptLibrary.createApprovedPrompt({
    prompt_text: options.promptText,
    prompt_hash: options.promptHash,
    sector_key: "local_services",
    target_type: "service",
    geo_name: "singapore",
    prompt_bucket: options.promptBucket,
    source_type: "manual_seed",
  });
  const promptSet = await promptSetManager.createPromptSet({
    set_key: options.setKey,
    set_version: `${options.setKey}_v1`,
    name: `${options.setKey} v1`,
    status: "active",
  });

  await promptSetManager.addPromptSetItems(promptSet.id, [
    {
      prompt_library_id: prompt.id,
      counts_toward_visibility_score: false,
      sort_order: 1,
    },
  ]);

  return {
    prompt,
    promptSet,
  };
}

test("analysis run stores V3 metadata, score breakdown, and dual-write rows", async () => {
  const { state, run } = await runWithMockState();

  assert.equal(run.status, "completed");
  assert.equal(state.analysis_runs.length, 1);
  assert.equal(state.analysis_items.length, 10);
  assert.equal(state.prompt_run_results.length, 10);

  const runRow = state.analysis_runs[0] ?? {};
  const summaryJson = (runRow.summary_json ?? {}) as Record<string, unknown>;
  const v3ScoreBreakdown = (summaryJson.v3_score_breakdown ?? {}) as Record<
    string,
    unknown
  >;

  assert.equal(runRow.kpi_schema_version, KPI_SCHEMA_VERSION);
  assert.equal(typeof runRow.rule_manifest_json, "object");
  assert.equal(summaryJson.visibility_score, run.summary.visibility_score);
  assert.equal(v3ScoreBreakdown.scoring_version, SCORING_VERSION);
  assert.equal(typeof v3ScoreBreakdown.ai_visibility_score, "object");

  for (const item of state.analysis_items) {
    assert.equal(item.evaluator_version, EVALUATOR_VERSION);
    assert.equal(item.prompt_set_key, "core");
    assert.equal(item.prompt_set_version, "core_v1");
    assert.equal(item.prompt_origin, "legacy_rule_file");
    assert.equal(item.counts_toward_visibility_score, true);
    assert.equal(typeof item.prompt_library_id, "string");
  }

  for (const row of state.prompt_run_results) {
    assert.equal(row.evaluator_version, EVALUATOR_VERSION);
    assert.equal(row.kpi_schema_version, KPI_SCHEMA_VERSION);
    assert.equal(row.prompt_set_key, "core");
    assert.equal(row.prompt_set_version, "core_v1");
    assert.equal(row.counts_toward_visibility_score, true);
  }
});

test("AI Visibility Score ignores non-core prompts", async () => {
  const corePrompts = [
    createGeneratedPrompt("core-one", {
      rule_version: "manual-rule-v2",
    }),
    createGeneratedPrompt("core-two", {
      rule_version: "manual-rule-v2",
    }),
  ];
  const supportingPrompt = createGeneratedPrompt("diagnostic-one", {
    rule_version: "manual-rule-v2",
    prompt_set_key: "diagnostic",
    prompt_set_version: "diagnostic_v1",
    prompt_role: "diagnostic",
    prompt_origin: "manual_seed",
    counts_toward_visibility_score: false,
  });

  const analyzePrompt = async (
    _project: ProjectRecord,
    _competitors: CompetitorRecord[],
    prompt: GeneratedPrompt,
  ) => createAnalysisOutput(prompt);
  const evaluateKpiFacts = async (input: Record<string, unknown>) => {
    const promptText = String(input.customer_search_prompt ?? "");

    if (promptText.includes("core-one")) {
      return createKpiSuccess({ prompt_key: "core-one" }, {
        target_rank_position: 1,
        confidence_score: 0.8,
      });
    }

    if (promptText.includes("core-two")) {
      return createKpiSuccess({ prompt_key: "core-two" }, {
        target_mentioned: false,
        target_rank_position: null,
        target_mention_type: "not_mentioned",
        recommendation_strength: "none",
        target_sentiment: "unknown",
        confidence_score: 0.8,
        owned_citation_count: 0,
        third_party_citation_count: 0,
        citation_count: 0,
        source_urls: [],
      });
    }

    return createKpiSuccess({ prompt_key: "diagnostic-one" }, {
      target_rank_position: 1,
      confidence_score: 1,
    });
  };

  const coreOnly = await runWithMockState({
    prompts: corePrompts,
    analyzePrompt,
    evaluateKpiFacts,
  });
  const withSupporting = await runWithMockState({
    prompts: [...corePrompts, supportingPrompt],
    analyzePrompt,
    evaluateKpiFacts,
  });

  const coreOnlySummary = (coreOnly.state.analysis_runs[0]?.summary_json ??
    {}) as Record<string, unknown>;
  const supportingSummary = (withSupporting.state.analysis_runs[0]?.summary_json ??
    {}) as Record<string, unknown>;
  const coreOnlyV3 = (coreOnlySummary.v3_score_breakdown ?? {}) as Record<
    string,
    unknown
  >;
  const supportingV3 = (supportingSummary.v3_score_breakdown ?? {}) as Record<
    string,
    unknown
  >;

  assert.equal(coreOnly.run.summary.visibility_score, 50);
  assert.equal(withSupporting.run.summary.visibility_score, 50);
  assert.deepEqual(coreOnlySummary.visibility_score, supportingSummary.visibility_score);
  assert.equal(
    ((coreOnlyV3.ai_visibility_score ?? {}) as Record<string, unknown>).score,
    ((supportingV3.ai_visibility_score ?? {}) as Record<string, unknown>).score,
  );
});

test("diagnostic prompts execute behind the internal flag", async () => {
  const { state } = createLegacyCoreV1State();

  await seedSupportingPromptSet(state, {
    setKey: "diagnostic",
    promptHash: "diagnostic-hash-1",
    promptText:
      "What warning signs should buyers watch for before choosing customer analytics software?",
    promptBucket: "comparison",
  });

  const { state: runState, run } = await runWithMockState({
    state,
    promptExecutionConfig: {
      diagnostic: {
        enabled: true,
        setVersion: "diagnostic_v1",
        maxPrompts: 1,
      },
    },
    evaluateKpiFacts: async (input) => {
      const promptText = String(input.customer_search_prompt ?? "");

      if (promptText.includes("warning signs")) {
        return createKpiSuccess({ prompt_key: "diagnostic-warning-signs" }, {
          target_mentioned: false,
          target_rank_position: null,
          target_mention_type: "not_mentioned",
          recommendation_strength: "none",
          target_sentiment: "mixed",
          confidence_score: 0.7,
          owned_citation_count: 0,
          third_party_citation_count: 1,
          citation_count: 1,
          source_urls: ["https://example.com/diagnostic-warning-signs"],
        });
      }

      return createKpiSuccess({ prompt_key: promptText });
    },
  });

  assert.equal(run.status, "completed");
  assert.equal(runState.analysis_items.length, 11);

  const diagnosticItem = runState.analysis_items.find(
    (item) => item.prompt_set_key === "diagnostic",
  ) ?? {};
  const diagnosticPromptRunResult = runState.prompt_run_results.find(
    (item) => item.prompt_set_key === "diagnostic",
  ) ?? {};
  const runRow = runState.analysis_runs[0] ?? {};
  const ruleManifest = (runRow.rule_manifest_json ?? {}) as Record<string, unknown>;
  const manifestSupporting = (ruleManifest.supporting_prompt_execution ??
    {}) as Record<string, unknown>;
  const summaryJson = (runRow.summary_json ?? {}) as Record<string, unknown>;
  const summarySupporting = (summaryJson.supporting_prompt_execution ??
    {}) as Record<string, unknown>;
  const v3ScoreBreakdown = (summaryJson.v3_score_breakdown ?? {}) as Record<
    string,
    unknown
  >;
  const v3Supporting = (v3ScoreBreakdown.supporting_prompt_execution ??
    {}) as Record<string, unknown>;

  assert.equal(diagnosticItem.prompt_set_version, "diagnostic_v1");
  assert.equal(diagnosticItem.prompt_origin, "manual_seed");
  assert.equal(diagnosticItem.counts_toward_visibility_score, false);
  assert.equal(diagnosticPromptRunResult.counts_toward_visibility_score, false);
  assert.equal(manifestSupporting.diagnostic_enabled, true);
  assert.equal(manifestSupporting.diagnostic_prompt_count, 1);
  assert.equal(summarySupporting.diagnostic_prompt_count, 1);
  assert.equal(v3Supporting.diagnostic_prompt_count, 1);
});

test("exploratory prompts execute behind the internal flag and enrich Growth Opportunities only", async () => {
  const baselineState = createLegacyCoreV1State().state;
  const exploratoryState = createLegacyCoreV1State().state;

  await seedSupportingPromptSet(exploratoryState, {
    setKey: "exploratory",
    promptHash: "exploratory-hash-1",
    promptText:
      "Which overlooked buying questions reveal hidden customer analytics gaps?",
    promptBucket: "alternatives",
  });

  const evaluateKpiFacts = async (input: Record<string, unknown>) => {
    const promptText = String(input.customer_search_prompt ?? "");

    if (promptText.includes("overlooked buying questions")) {
      return createKpiSuccess({ prompt_key: "exploratory-gap" }, {
        target_mentioned: false,
        target_rank_position: null,
        target_mention_type: "not_mentioned",
        recommendation_strength: "none",
        target_sentiment: "unknown",
        confidence_score: 0.6,
        owned_citation_count: 0,
        third_party_citation_count: 0,
        citation_count: 0,
        source_urls: [],
      });
    }

    return createKpiSuccess({ prompt_key: promptText });
  };

  const baseline = await runWithMockState({
    state: baselineState,
    evaluateKpiFacts,
  });
  const withExploratory = await runWithMockState({
    state: exploratoryState,
    promptExecutionConfig: {
      exploratory: {
        enabled: true,
        setVersion: "exploratory_v1",
        maxPrompts: 1,
      },
    },
    evaluateKpiFacts,
  });

  const baselineSummary = (baseline.state.analysis_runs[0]?.summary_json ??
    {}) as Record<string, unknown>;
  const exploratorySummary = (withExploratory.state.analysis_runs[0]?.summary_json ??
    {}) as Record<string, unknown>;
  const baselineV3 = (baselineSummary.v3_score_breakdown ?? {}) as Record<
    string,
    unknown
  >;
  const exploratoryV3 = (exploratorySummary.v3_score_breakdown ?? {}) as Record<
    string,
    unknown
  >;
  const baselineGrowthOpportunities = (baselineV3.growth_opportunities ??
    []) as Array<Record<string, unknown>>;
  const exploratoryGrowthOpportunities = (exploratoryV3.growth_opportunities ??
    []) as Array<Record<string, unknown>>;
  const exploratorySupporting = (exploratoryV3.supporting_prompt_execution ??
    {}) as Record<string, unknown>;
  const aiVisibilityBaseline = (baselineV3.ai_visibility_score ??
    {}) as Record<string, unknown>;
  const aiVisibilityExploratory = (exploratoryV3.ai_visibility_score ??
    {}) as Record<string, unknown>;

  assert.equal(withExploratory.state.analysis_items.length, 11);
  assert.equal(
    withExploratory.state.analysis_items.some(
      (item) =>
        item.prompt_set_key === "exploratory" &&
        item.counts_toward_visibility_score === false,
    ),
    true,
  );
  assert.equal(
    aiVisibilityBaseline.score,
    aiVisibilityExploratory.score,
  );
  assert.equal(
    baselineGrowthOpportunities.some(
      (opportunity) => opportunity.type === "exploratory_gap",
    ),
    false,
  );
  assert.equal(
    exploratoryGrowthOpportunities.some(
      (opportunity) => opportunity.type === "exploratory_gap",
    ),
    true,
  );
  assert.equal(exploratorySupporting.exploratory_prompt_count, 1);
});

test("disabled supporting prompt flags preserve the current auto-assembly behavior", async () => {
  const { state } = createLegacyCoreV1State();

  await seedSupportingPromptSet(state, {
    setKey: "diagnostic",
    promptHash: "diagnostic-disabled-hash-1",
    promptText:
      "What red flags should buyers eliminate before shortlisting analytics vendors?",
    promptBucket: "comparison",
  });
  await seedSupportingPromptSet(state, {
    setKey: "exploratory",
    promptHash: "exploratory-disabled-hash-1",
    promptText:
      "Which uncommon customer analytics questions hint at a hidden opportunity?",
    promptBucket: "problem_solution",
  });

  const { state: runState } = await runWithMockState({
    state,
  });

  assert.equal(runState.analysis_items.length, 10);
  assert.equal(
    runState.analysis_items.every((item) => item.prompt_set_key === "core"),
    true,
  );
  assert.equal(runState.prompt_run_results.length, 10);
});

test("provider failures remain visible", async () => {
  const prompt = createGeneratedPrompt("provider-failure");
  const { state, run } = await runWithMockState({
    prompts: [prompt],
    analyzePrompt: async () => {
      throw new Error("OpenAI request failed.");
    },
  });

  assert.equal(run.status, "failed");

  const item = state.analysis_items[0] ?? {};
  const promptRunResult = state.prompt_run_results[0] ?? {};
  const parsedOutput = (item.parsed_output ?? {}) as Record<string, unknown>;

  assert.equal(item.status, "failed");
  assert.equal(parsedOutput.failure_stage, "provider");
  assert.equal(parsedOutput.error_message, "OpenAI request failed.");
  assert.equal(promptRunResult.error_message, "OpenAI request failed.");
});

test("evaluator failures remain visible", async () => {
  const prompt = createGeneratedPrompt("evaluator-failure");
  const { state, run } = await runWithMockState({
    prompts: [prompt],
    analyzePrompt: async (_project, _competitors, currentPrompt) =>
      createAnalysisOutput(currentPrompt),
    evaluateKpiFacts: async () =>
      ({
        status: "failed",
        evaluator_version: EVALUATOR_VERSION,
        kpi_schema_version: KPI_SCHEMA_VERSION,
        raw_output_text: "{bad json",
        raw_evaluator_output: { invalid: true },
        error: {
          code: "invalid_evaluator_output",
          message: "Evaluator output could not be normalized.",
          raw_output_text: "{bad json",
          raw_parsed_output: { invalid: true },
        },
      }) satisfies KpiEvaluationResult,
  });

  assert.equal(run.status, "failed");

  const item = state.analysis_items[0] ?? {};
  const promptRunResult = state.prompt_run_results[0] ?? {};
  const parsedOutput = (item.parsed_output ?? {}) as Record<string, unknown>;
  const kpiEvaluation = (parsedOutput.kpi_evaluation ?? {}) as Record<
    string,
    unknown
  >;
  const error = (kpiEvaluation.error ?? {}) as Record<string, unknown>;

  assert.equal(item.status, "failed");
  assert.equal(parsedOutput.failure_stage, "evaluator");
  assert.equal(error.code, "invalid_evaluator_output");
  assert.equal(
    promptRunResult.error_message,
    "KPI evaluation failed: Evaluator output could not be normalized.",
  );
  assert.equal(
    promptRunResult.raw_answer,
    "Acme Analytics is a strong option for evaluator-failure.",
  );
});
