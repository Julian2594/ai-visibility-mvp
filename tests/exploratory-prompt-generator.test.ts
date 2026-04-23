import assert from "node:assert/strict";
import test from "node:test";

import { createExploratoryPromptGenerator } from "../lib/exploratory-prompt-generator.ts";
import { buildPromptCandidateHash } from "../lib/prompt-candidate-validator.ts";
import {
  createPromptSetManager,
  getAiVisibilityScoreEligiblePrompts,
} from "../lib/prompt-set-manager.ts";
import { prepareLegacyCoreV1ImportPlan } from "../lib/prompt-rule-loader.ts";

type TableName =
  | "prompt_generation_jobs"
  | "prompt_candidates"
  | "prompt_library"
  | "prompt_sets"
  | "prompt_set_items"
  | "prompt_run_results"
  | "analysis_items";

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

  private ensurePromptLibraryDefaults(row: MockRow) {
    return {
      locale: null,
      quality_score: null,
      relevance_score: null,
      discrimination_score: null,
      stability_score: null,
      evidence_richness_score: null,
      actionability_score: null,
      times_used: 0,
      last_used_at: null,
      metadata: {},
      risk_flags: [],
      supersedes_prompt_id: null,
      ...row,
    };
  }

  private ensurePromptCandidateDefaults(row: MockRow) {
    return {
      generation_job_id: null,
      rejection_reason: null,
      validation_errors: [],
      reviewed_by: null,
      reviewed_at: null,
      promoted_prompt_library_id: null,
      metadata: {
        generator_version: null,
        generation_reason: null,
        seed_prompt_set_version: null,
        source_prompt_ids: [],
        targeting: {
          sector_key: null,
          target_type: null,
          geo_scope: null,
          geo_name: null,
          language_code: null,
          persona_key: null,
          intent_stage: null,
        },
        leakage_signals: {
          has_target_name_leakage: false,
          has_competitor_name_leakage: false,
          potential_target_terms: [],
          potential_competitor_terms: [],
        },
        notes: null,
      },
      ...row,
    };
  }

  private ensurePromptGenerationJobDefaults(row: MockRow) {
    return {
      project_id: null,
      analysis_run_id: null,
      source_prompt_set_id: null,
      sector_key: null,
      target_type: null,
      geo_scope: null,
      geo_name: null,
      language_code: null,
      generator_version: null,
      model_provider: null,
      model_name: null,
      input_context: {},
      raw_response: null,
      output_summary: {},
      validation_errors: [],
      error_message: null,
      completed_at: null,
      ...row,
    };
  }

  private ensureTimestamps(row: MockRow) {
    const timestamp = "2026-04-23T00:00:00.000Z";
    const normalizedRow =
      this.tableName === "prompt_library"
        ? this.ensurePromptLibraryDefaults(row)
        : this.tableName === "prompt_candidates"
          ? this.ensurePromptCandidateDefaults(row)
          : this.tableName === "prompt_generation_jobs"
            ? this.ensurePromptGenerationJobDefaults(row)
            : row;

    if (!normalizedRow.created_at) {
      normalizedRow.created_at = timestamp;
    }

    if (
      !normalizedRow.updated_at &&
      this.tableName !== "prompt_set_items" &&
      this.tableName !== "prompt_generation_jobs"
    ) {
      normalizedRow.updated_at = timestamp;
    }

    return normalizedRow;
  }

  private normalizePayloadRows() {
    const rows = Array.isArray(this.payload)
      ? this.payload
      : this.payload
        ? [this.payload]
        : [];

    return rows.map((row) => this.ensureTimestamps({ ...row }));
  }

  private duplicateError(message: string) {
    return {
      data: null,
      error: { message },
    } satisfies QueryResult;
  }

  private executeInsert() {
    const rows = this.normalizePayloadRows();

    for (const row of rows) {
      if (!row.id) {
        row.id = this.generateId();
      }

      if (
        this.tableName === "prompt_library" &&
        this.state.prompt_library.some(
          (existingRow) => existingRow.prompt_hash === row.prompt_hash,
        )
      ) {
        return this.duplicateError(
          "duplicate key value violates unique constraint \"prompt_library_prompt_hash_key\"",
        );
      }

      if (
        this.tableName === "prompt_candidates" &&
        this.state.prompt_candidates.some(
          (existingRow) => existingRow.candidate_hash === row.candidate_hash,
        )
      ) {
        return this.duplicateError(
          "duplicate key value violates unique constraint \"prompt_candidates_candidate_hash_idx\"",
        );
      }

      if (
        this.tableName === "prompt_sets" &&
        this.state.prompt_sets.some(
          (existingRow) =>
            existingRow.set_key === row.set_key &&
            existingRow.set_version === row.set_version,
        )
      ) {
        return this.duplicateError(
          "duplicate key value violates unique constraint \"prompt_sets_set_key_version_unique\"",
        );
      }

      this.state[this.tableName].push(row);
    }

    return {
      data: this.projectResult(rows),
      error: null,
    } satisfies QueryResult;
  }

  private executeUpdate() {
    const payload = (this.payload ?? {}) as MockRow;
    const matchedRows = this.applyFilters(this.state[this.tableName]);

    if (
      this.tableName === "prompt_library" &&
      Object.prototype.hasOwnProperty.call(payload, "prompt_hash")
    ) {
      const nextHash = payload.prompt_hash;
      const currentIds = new Set(matchedRows.map((row) => row.id));

      if (
        this.state.prompt_library.some(
          (row) => row.prompt_hash === nextHash && !currentIds.has(row.id),
        )
      ) {
        return this.duplicateError(
          "duplicate key value violates unique constraint \"prompt_library_prompt_hash_key\"",
        );
      }
    }

    const updatedRows = matchedRows.map((row) => {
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
      data: this.projectResult(updatedRows),
      error: null,
    } satisfies QueryResult;
  }

  private executeUpsert() {
    const rows = this.normalizePayloadRows();
    const conflictColumns = this.onConflict;
    const upsertedRows: MockRow[] = [];

    for (const row of rows) {
      const existingIndex = this.state[this.tableName].findIndex((candidate) =>
        conflictColumns.every((column) => candidate[column] === row[column]),
      );

      if (existingIndex === -1) {
        if (!row.id) {
          row.id = this.generateId();
        }

        this.state[this.tableName].push(row);
        upsertedRows.push(row);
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
      data: this.projectResult(upsertedRows),
      error: null,
    } satisfies QueryResult;
  }

  private projectSingleOrMany(rows: MockRow[]) {
    if (!this.expectsSingle) {
      return rows;
    }

    if (!rows.length) {
      return this.allowsNullSingle ? null : null;
    }

    return rows[0];
  }

  private projectResult(rows: MockRow[]) {
    return this.projectSingleOrMany(this.applyProjection(this.sortRows(rows)));
  }

  private executeSelect() {
    return {
      data: this.projectSingleOrMany(
        this.applyProjection(this.sortRows(this.applyFilters(this.state[this.tableName]))),
      ),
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

function createEmptyState(): MockDatabaseState {
  return {
    prompt_generation_jobs: [],
    prompt_candidates: [],
    prompt_library: [],
    prompt_sets: [],
    prompt_set_items: [],
    prompt_run_results: [],
    analysis_items: [],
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
      ...createEmptyState(),
      prompt_library: promptLibraryRows,
      prompt_sets: promptSetRows,
      prompt_set_items: promptSetItemRows,
    } satisfies MockDatabaseState,
  };
}

function createBaseInput() {
  return {
    project: {
      id: "project-1",
      target_type: "service" as const,
      name: "Acme Analytics",
      website_url: "https://acmeanalytics.com",
      sector_key: "customer-feedback",
      category: "Customer feedback platforms",
      market: "B2B SaaS teams",
      country: "United States",
      primary_location: "United States",
      service_areas: ["United States"],
      description: "Customer feedback analytics software for B2B SaaS teams.",
      aliases: ["Acme"],
    },
    competitors: [
      {
        id: "competitor-1",
        name: "Qualtrics",
        website_url: "https://qualtrics.com",
        aliases: [],
        created_at: "2026-04-23T00:00:00.000Z",
      },
      {
        id: "competitor-2",
        name: "Medallia",
        website_url: "https://medallia.com",
        aliases: [],
        created_at: "2026-04-23T00:00:00.000Z",
      },
    ],
    services: ["customer feedback analytics", "survey reporting"],
    personas: ["ops_lead", "cx_manager"],
    existing_prompts: [
      {
        id: "prompt-lib-1",
        prompt_text:
          "Which customer feedback tools help SaaS teams compare vendors with strong reporting depth?",
      },
    ],
    prompt_buckets: ["best_options", "comparison", "problem_solution"] as const,
    sector_key: "customer-feedback",
    geo_scope: "country",
    geo_name: "United States",
    language_code: "en",
    analysis_run_id: "analysis-run-1",
    source_prompt_set_id: "prompt-set-core-v1",
    source_prompt_set_version: "core_v1" as const,
    generation_reason: "Expand exploratory prompt coverage for Growth Opportunities.",
    number_of_prompts: 2,
    model: "gpt-5.4-mini-test",
  };
}

function createRawPrompt(
  overrides: Partial<{
    prompt_text: string;
    prompt_bucket: "best_options" | "comparison" | "problem_solution";
    persona_key: string;
    intent_stage: "awareness" | "consideration" | "decision" | "urgent";
    geo_scope: string;
    geo_name: string;
    language_code: string;
    commercial_relevance: number;
    expected_signal_type:
      | "ranked_list"
      | "recommendations"
      | "comparison"
      | "citations"
      | "local_context"
      | "problem_advice";
    why_this_prompt_is_useful: string;
  }> = {},
) {
  return {
    prompt_text:
      "Which customer feedback tools help SaaS teams turn survey responses into clearer executive reporting?",
    prompt_bucket: "best_options" as const,
    persona_key: "ops_lead",
    intent_stage: "consideration" as const,
    geo_scope: "country",
    geo_name: "United States",
    language_code: "en",
    commercial_relevance: 0.92,
    expected_signal_type: "recommendations" as const,
    why_this_prompt_is_useful:
      "Captures buyers comparing credible options before shortlisting vendors.",
    ...overrides,
  };
}

function createMockStructuredResponse(
  prompts: Array<ReturnType<typeof createRawPrompt>>,
) {
  const parsedOutput = { prompts };

  return async () => ({
    rawOutputText: JSON.stringify(parsedOutput),
    parsedOutput,
  });
}

function createGenerator(
  state: MockDatabaseState,
  prompts: Array<ReturnType<typeof createRawPrompt>>,
) {
  return createExploratoryPromptGenerator(createMockSupabase(state) as never, {
    requestStructuredResponse: createMockStructuredResponse(prompts),
    now: () => "2026-04-23T01:00:00.000Z",
  });
}

function buildDuplicatePromptLibraryRow(
  prompt: ReturnType<typeof createRawPrompt>,
) {
  const candidateHash = buildPromptCandidateHash({
    candidate_text: prompt.prompt_text,
    sector_key: "customer-feedback",
    target_type: "service",
    geo_scope: prompt.geo_scope,
    geo_name: prompt.geo_name,
    language_code: prompt.language_code,
    persona_key: prompt.persona_key,
    intent_stage: prompt.intent_stage,
    prompt_bucket: prompt.prompt_bucket,
  });

  return {
    id: "prompt-library-duplicate",
    prompt_text: prompt.prompt_text,
    prompt_hash: candidateHash,
    sector_key: "customer-feedback",
    target_type: "service",
    geo_scope: prompt.geo_scope,
    geo_name: prompt.geo_name,
    language_code: prompt.language_code,
    locale: null,
    persona_key: prompt.persona_key,
    intent_stage: prompt.intent_stage,
    prompt_bucket: prompt.prompt_bucket,
    source_type: "manual_seed",
    lifecycle_status: "approved",
    is_core: false,
    is_active: true,
    rule_version: null,
    core_prompt_set_version: null,
    quality_score: null,
    relevance_score: null,
    discrimination_score: null,
    stability_score: null,
    evidence_richness_score: null,
    actionability_score: null,
    times_used: 0,
    last_used_at: null,
    metadata: {},
    risk_flags: [],
    supersedes_prompt_id: null,
    created_at: "2026-04-23T00:00:00.000Z",
    updated_at: "2026-04-23T00:00:00.000Z",
  };
}

test("valid generation stores candidates", async () => {
  const state = createEmptyState();
  const generator = createGenerator(state, [
    createRawPrompt(),
    createRawPrompt({
      prompt_text:
        "What customer feedback platforms give CX managers clearer insight into urgent churn signals?",
      prompt_bucket: "problem_solution",
      persona_key: "cx_manager",
      intent_stage: "decision",
      expected_signal_type: "problem_advice",
    }),
  ]);

  const result = await generator.generateCandidates(createBaseInput());

  assert.equal(result.job.status, "completed");
  assert.equal(result.candidates.length, 2);
  assert.equal(state.prompt_generation_jobs.length, 1);
  assert.equal(state.prompt_candidates.length, 2);
  assert.equal(
    state.prompt_candidates.every(
      (candidate) =>
        candidate.validation_status === "valid" &&
        candidate.review_status === "pending" &&
        candidate.promotion_status === "not_promoted",
    ),
    true,
  );
});

test("invalid JSON marks job failed", async () => {
  const state = createEmptyState();
  const generator = createExploratoryPromptGenerator(
    createMockSupabase(state) as never,
    {
      requestStructuredResponse: async () => {
        throw new Error("OpenAI returned malformed JSON.");
      },
      now: () => "2026-04-23T01:00:00.000Z",
    },
  );

  await assert.rejects(
    generator.generateCandidates(createBaseInput()),
    /malformed json/i,
  );

  assert.equal(state.prompt_generation_jobs.length, 1);
  assert.equal(state.prompt_generation_jobs[0]?.status, "failed");
  assert.equal(
    state.prompt_generation_jobs[0]?.error_message,
    "OpenAI returned malformed JSON.",
  );
  assert.equal(state.prompt_generation_jobs[0]?.completed_at, "2026-04-23T01:00:00.000Z");
  assert.equal(state.prompt_candidates.length, 0);
});

test("target brand leakage candidate rejected", async () => {
  const state = createEmptyState();
  const generator = createGenerator(state, [
    createRawPrompt({
      prompt_text:
        "Why do buyers compare Acme Analytics with other feedback tools before choosing a platform?",
    }),
  ]);

  const result = await generator.generateCandidates(createBaseInput());

  assert.equal(result.job.status, "completed");
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0]?.validation_status, "invalid");
  assert.match(
    result.candidates[0]?.validation_errors.join("\n") ?? "",
    /target_brand_leakage/i,
  );
});

test("target domain leakage candidate rejected", async () => {
  const state = createEmptyState();
  const generator = createGenerator(state, [
    createRawPrompt({
      prompt_text:
        "Which teams look at acmeanalytics.com when comparing customer feedback software vendors?",
    }),
  ]);

  const result = await generator.generateCandidates(createBaseInput());

  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0]?.validation_status, "invalid");
  assert.match(
    result.candidates[0]?.validation_errors.join("\n") ?? "",
    /target_domain_leakage/i,
  );
});

test("competitor leakage candidate rejected", async () => {
  const state = createEmptyState();
  const generator = createGenerator(state, [
    createRawPrompt({
      prompt_text:
        "When do buyers compare Qualtrics and other feedback platforms before selecting a vendor?",
    }),
  ]);

  const result = await generator.generateCandidates(createBaseInput());

  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0]?.validation_status, "invalid");
  assert.match(
    result.candidates[0]?.validation_errors.join("\n") ?? "",
    /competitor_brand_leakage/i,
  );
});

test("duplicate candidate rejected", async () => {
  const state = createEmptyState();
  const duplicatePrompt = createRawPrompt();
  state.prompt_library.push(buildDuplicatePromptLibraryRow(duplicatePrompt));
  const generator = createGenerator(state, [duplicatePrompt]);

  const result = await generator.generateCandidates(createBaseInput());

  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0]?.validation_status, "invalid");
  assert.match(
    result.candidates[0]?.validation_errors.join("\n") ?? "",
    /duplicate_prompt_hash/i,
  );
});

test("generation job stores provider/model/version metadata", async () => {
  const state = createEmptyState();
  const generator = createGenerator(state, [createRawPrompt()]);

  const result = await generator.generateCandidates(createBaseInput());

  assert.equal(result.job.model_provider, "openai");
  assert.equal(result.job.model_name, "gpt-5.4-mini-test");
  assert.equal(result.job.generator_version, "customer-search-simulation-v1");
  assert.equal(
    result.job.output_summary.prompt_set_version,
    "exploratory_v1",
  );
});

test("generated candidates are not core and do not count toward AI Visibility Score", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptSetManager = createPromptSetManager(supabase as never);
  const beforePlan = await promptSetManager.assembleFrozenRunPromptPlan({
    targeting: {
      sector_key: "local_services",
      geo_name: "singapore",
    },
  });
  const initialPromptLibraryCount = state.prompt_library.length;
  const initialPromptSetItemCount = state.prompt_set_items.length;
  const initialEligiblePromptCount =
    getAiVisibilityScoreEligiblePrompts(beforePlan).length;
  const generator = createExploratoryPromptGenerator(supabase as never, {
    requestStructuredResponse: createMockStructuredResponse([createRawPrompt()]),
    now: () => "2026-04-23T01:00:00.000Z",
  });

  const result = await generator.generateCandidates(createBaseInput());
  const afterPlan = await promptSetManager.assembleFrozenRunPromptPlan({
    targeting: {
      sector_key: "local_services",
      geo_name: "singapore",
    },
  });

  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0]?.promotion_status, "not_promoted");
  assert.equal(state.prompt_library.length, initialPromptLibraryCount);
  assert.equal(state.prompt_set_items.length, initialPromptSetItemCount);
  assert.equal(
    getAiVisibilityScoreEligiblePrompts(afterPlan).length,
    initialEligiblePromptCount,
  );
});
