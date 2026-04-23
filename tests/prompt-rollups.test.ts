import assert from "node:assert/strict";
import test from "node:test";

import { createPromptRollupsStore } from "../lib/prompt-rollups.ts";

type TableName =
  | "prompt_run_results"
  | "prompt_performance_rollups"
  | "prompt_library";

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
  private operation: "select" | "update" | "upsert" = "select";
  private filters: Array<
    | { kind: "eq"; column: string; value: unknown }
    | { kind: "in"; column: string; values: unknown[] }
  > = [];
  private selectedColumns = "*";
  private payload: MockRow[] | MockRow | null = null;
  private onConflict: string[] = [];
  private expectsSingle = false;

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
        const rowValue = row[filter.column];

        if (filter.kind === "eq") {
          return rowValue === filter.value;
        }

        return filter.values.includes(rowValue);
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

  private ensureRowDefaults(row: MockRow) {
    const nextRow = { ...row };
    const createdAt = "2026-04-24T00:00:00.000Z";

    if (!nextRow.id) {
      nextRow.id = this.generateId();
    }

    if (!nextRow.created_at) {
      nextRow.created_at = createdAt;
    }

    if (this.tableName === "prompt_library" && !nextRow.updated_at) {
      nextRow.updated_at = createdAt;
    }

    if (this.tableName === "prompt_performance_rollups") {
      if (!nextRow.recommendation) {
        nextRow.recommendation = {};
      }
    }

    return nextRow;
  }

  private projectSingleOrMany(rows: MockRow[]) {
    if (!this.expectsSingle) {
      return rows;
    }

    return rows[0] ?? null;
  }

  private executeSelect() {
    return {
      data: this.projectSingleOrMany(
        this.applyProjection(this.applyFilters(this.state[this.tableName])),
      ),
      error: null,
    } satisfies QueryResult;
  }

  private executeUpdate() {
    const payload = (this.payload ?? {}) as MockRow;
    const matchedRows = this.applyFilters(this.state[this.tableName]).map((row) => {
      const nextRow = this.ensureRowDefaults({
        ...row,
        ...payload,
        updated_at: "2026-04-24T00:00:00.000Z",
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
    const rows = (Array.isArray(this.payload) ? this.payload : [this.payload]).flatMap(
      (row) => (row ? [{ ...row }] : []),
    );
    const upsertedRows: MockRow[] = [];

    for (const row of rows) {
      const existingIndex = this.state[this.tableName].findIndex((candidate) =>
        this.onConflict.every((column) => candidate[column] === row[column]),
      );

      if (existingIndex === -1) {
        const insertedRow = this.ensureRowDefaults(row);

        this.state[this.tableName].push(insertedRow);
        upsertedRows.push(insertedRow);
        continue;
      }

      const existingRow = this.state[this.tableName][existingIndex];
      const nextRow = this.ensureRowDefaults({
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
      case "update":
        return this.executeUpdate();
      case "upsert":
        return this.executeUpsert();
      case "select":
      default:
        return this.executeSelect();
    }
  }
}

function createMockSupabase(state: MockDatabaseState) {
  let nextId = 1000;

  return {
    from(tableName: string) {
      return new MockSupabaseQueryBuilder(
        state,
        tableName as TableName,
        () => `mock-${nextId++}`,
      );
    },
  };
}

function roundTo(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function createPromptLibraryRow(
  id: string,
  overrides: Partial<MockRow> = {},
): MockRow {
  return {
    id,
    prompt_text: "Which customer analytics tools would you recommend for SaaS teams?",
    prompt_hash: `${id}-hash`,
    sector_key: "saas",
    target_type: "service",
    geo_scope: null,
    geo_name: "singapore",
    language_code: "en",
    locale: "en-SG",
    persona_key: null,
    intent_stage: null,
    prompt_bucket: "best_options",
    source_type: "manual_seed",
    lifecycle_status: "active",
    is_core: true,
    is_active: true,
    rule_version: "manual-rule-v1",
    core_prompt_set_version: "core_v1",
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
    created_at: "2026-04-01T00:00:00.000Z",
    updated_at: "2026-04-01T00:00:00.000Z",
    ...overrides,
  };
}

function createPromptRunResultRow(
  id: string,
  overrides: Partial<MockRow> = {},
): MockRow {
  return {
    id,
    prompt_library_id: "prompt-library-1",
    prompt_set_id: "prompt-set-core-v1",
    prompt_set_version: "core_v1",
    evaluator_version: "kpi-evaluator-v1",
    kpi_schema_version: "kpi_facts_v1",
    target_mentioned: true,
    target_rank_position: 1,
    recommendation_strength: "strong",
    competitor_mentions_count: 2,
    competitor_results: [
      {
        name: "Beta Insights",
        mentioned: true,
        rank_position: 2,
        recommendation_strength: "moderate",
      },
    ],
    citation_count: 2,
    evidence_richness_score: 0.8,
    actionability_score: 0.7,
    confidence_score: 0.9,
    visibility_score: 82,
    error_message: null,
    evaluator_output: {
      target_mention_type: "top_recommendation",
      answer_structure: {
        has_clear_recommendations: true,
        has_comparison: true,
      },
    },
    created_at: "2026-04-10T00:00:00.000Z",
    ...overrides,
  };
}

function createState(overrides: Partial<MockDatabaseState> = {}): MockDatabaseState {
  return {
    prompt_library: [createPromptLibraryRow("prompt-library-1")],
    prompt_run_results: [],
    prompt_performance_rollups: [],
    ...overrides,
  };
}

test("rollup computes times_used", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("run-1", {
        created_at: "2026-04-10T00:00:00.000Z",
      }),
      createPromptRunResultRow("run-2", {
        created_at: "2026-04-11T00:00:00.000Z",
      }),
      createPromptRunResultRow("run-3", {
        created_at: "2026-04-12T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const result = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });

  assert.equal(result.rollups.length, 1);
  assert.equal(result.rollups[0]?.times_used, 3);
});

test("rollup computes mention, recommendation, and top rates", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("run-top", {
        target_rank_position: 1,
        recommendation_strength: "strong",
        evaluator_output: {
          target_mention_type: "top_recommendation",
          answer_structure: {
            has_clear_recommendations: true,
            has_comparison: true,
          },
        },
      }),
      createPromptRunResultRow("run-recommended", {
        target_rank_position: 2,
        recommendation_strength: "moderate",
        evaluator_output: {
          target_mention_type: "recommended_option",
          answer_structure: {
            has_clear_recommendations: true,
            has_comparison: true,
          },
        },
        created_at: "2026-04-11T00:00:00.000Z",
      }),
      createPromptRunResultRow("run-passing", {
        target_rank_position: 5,
        recommendation_strength: "weak",
        evaluator_output: {
          target_mention_type: "passing_mention",
          answer_structure: {
            has_clear_recommendations: false,
            has_comparison: false,
          },
        },
        created_at: "2026-04-12T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const result = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });
  const rollup = result.rollups[0];

  assert.ok(rollup);
  assert.equal(rollup.mention_rate, 1);
  assert.equal(rollup.recommendation_rate, 0.6667);
  assert.equal(rollup.top_3_rate, 0.6667);
  assert.equal(rollup.top_recommendation_rate, 0.3333);
  assert.equal(rollup.passing_mention_rate, 0.3333);
});

test("quality formula works", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("run-1"),
      createPromptRunResultRow("run-2", {
        target_rank_position: 2,
        recommendation_strength: "moderate",
        visibility_score: 74,
        created_at: "2026-04-11T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const result = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });
  const rollup = result.rollups[0];

  assert.ok(rollup);
  assert.equal(
    rollup.quality_score,
    roundTo(
      0.3 * (rollup.relevance_score ?? 0) +
        0.2 * (rollup.discrimination_score ?? 0) +
        0.2 * (rollup.stability_score ?? 0) +
        0.15 * (rollup.evidence_richness_score ?? 0) +
        0.15 * (rollup.actionability_score ?? 0),
      4,
    ),
  );
});

test("mention rate alone does not produce high quality", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("mention-only-1", {
        target_rank_position: null,
        recommendation_strength: "none",
        competitor_mentions_count: 0,
        competitor_results: [],
        citation_count: 0,
        evidence_richness_score: 0,
        actionability_score: 0,
        visibility_score: 20,
        evaluator_output: {},
      }),
      createPromptRunResultRow("mention-only-2", {
        target_rank_position: null,
        recommendation_strength: "none",
        competitor_mentions_count: 0,
        competitor_results: [],
        citation_count: 0,
        evidence_richness_score: 0,
        actionability_score: 0,
        visibility_score: 20,
        evaluator_output: {},
        created_at: "2026-04-11T00:00:00.000Z",
      }),
      createPromptRunResultRow("mention-only-3", {
        target_rank_position: null,
        recommendation_strength: "none",
        competitor_mentions_count: 0,
        competitor_results: [],
        citation_count: 0,
        evidence_richness_score: 0,
        actionability_score: 0,
        visibility_score: 20,
        evaluator_output: {},
        created_at: "2026-04-12T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const result = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });
  const rollup = result.rollups[0];

  assert.ok(rollup);
  assert.equal(rollup.mention_rate, 1);
  assert.equal((rollup.quality_score ?? 1) < 0.4, true);
});

test("version-aware aggregation works", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("core-v1-a", {
        prompt_set_id: null,
        prompt_set_version: "core_v1",
        evaluator_version: "kpi-evaluator-v1",
      }),
      createPromptRunResultRow("core-v1-b", {
        prompt_set_id: null,
        prompt_set_version: "core_v1",
        evaluator_version: "kpi-evaluator-v1",
        created_at: "2026-04-11T00:00:00.000Z",
      }),
      createPromptRunResultRow("core-v2-a", {
        prompt_set_id: null,
        prompt_set_version: "core_v2",
        evaluator_version: "kpi-evaluator-v1",
        created_at: "2026-04-12T00:00:00.000Z",
      }),
      createPromptRunResultRow("core-v1-eval-v2", {
        prompt_set_id: null,
        prompt_set_version: "core_v1",
        evaluator_version: "kpi-evaluator-v2",
        created_at: "2026-04-13T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const result = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });
  const summary = new Map(
    result.rollups.map((rollup) => [
      `${rollup.prompt_set_version}:${rollup.evaluator_version}`,
      rollup.times_used,
    ]),
  );

  assert.equal(result.rollups.length, 3);
  assert.equal(summary.get("core_v1:kpi-evaluator-v1"), 2);
  assert.equal(summary.get("core_v2:kpi-evaluator-v1"), 1);
  assert.equal(summary.get("core_v1:kpi-evaluator-v2"), 1);
});

test("rollup can be re-run idempotently", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("run-1"),
      createPromptRunResultRow("run-2", {
        created_at: "2026-04-11T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const first = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });
  const second = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
  });

  assert.equal(state.prompt_performance_rollups.length, 1);
  assert.deepEqual(first.rollups, second.rollups);
});

test("prompt_library quality fields update only in a safe canonical scope", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("run-1"),
      createPromptRunResultRow("run-2", {
        prompt_set_id: null,
        prompt_set_version: "core_v2",
        created_at: "2026-04-11T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  const result = await store.refreshRollups({
    window_start: "2026-04-01",
    window_end: "2026-04-30",
    evaluator_version: "kpi-evaluator-v1",
    kpi_schema_version: "kpi_facts_v1",
    update_prompt_library_quality: true,
  });
  const promptLibraryRow = state.prompt_library[0] ?? {};

  assert.deepEqual(result.prompt_library_updates, ["prompt-library-1"]);
  assert.equal(promptLibraryRow.times_used, 2);
  assert.equal(typeof promptLibraryRow.quality_score, "number");
  assert.equal(typeof promptLibraryRow.last_used_at, "string");
});

test("prompt_library quality sync rejects unsafe slices", async () => {
  const state = createState({
    prompt_run_results: [
      createPromptRunResultRow("run-1"),
      createPromptRunResultRow("run-2", {
        created_at: "2026-04-11T00:00:00.000Z",
      }),
    ],
  });
  const store = createPromptRollupsStore(createMockSupabase(state) as never);

  await assert.rejects(
    store.refreshRollups({
      window_start: "2026-04-01",
      window_end: "2026-04-30",
      update_prompt_library_quality: true,
    }),
    /requires explicit evaluator_version and kpi_schema_version filters/i,
  );

  assert.equal(state.prompt_library[0]?.quality_score, null);
});
