import assert from "node:assert/strict";
import test from "node:test";

import { createPromptRunResultsStore } from "../lib/prompt-run-results.ts";

type MockRow = Record<string, unknown>;
type QueryError = { message?: string } | null;

type QueryResult = {
  data: MockRow[] | MockRow | null;
  error: QueryError;
};

class MockSupabaseQueryBuilder implements PromiseLike<QueryResult> {
  private readonly rows: MockRow[];
  private readonly generateId: () => string;
  private operation: "select" | "insert" | "update" = "select";
  private filters: Array<{ column: string; value: unknown }> = [];
  private selectedColumns = "*";
  private payload: MockRow | null = null;
  private expectsSingle = false;
  private allowsNullSingle = false;

  constructor(rows: MockRow[], generateId: () => string) {
    this.rows = rows;
    this.generateId = generateId;
  }

  select(columns = "*") {
    this.selectedColumns = columns;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value });
    return this;
  }

  maybeSingle() {
    this.expectsSingle = true;
    this.allowsNullSingle = true;
    return this;
  }

  insert(payload: MockRow) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: MockRow) {
    this.operation = "update";
    this.payload = payload;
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
      this.filters.every((filter) => row[filter.column] === filter.value),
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

  private executeSelect() {
    const rows = this.applyProjection(this.applyFilters(this.rows));

    if (!this.expectsSingle) {
      return {
        data: rows,
        error: null,
      } satisfies QueryResult;
    }

    if (!rows.length) {
      return {
        data: null,
        error: this.allowsNullSingle ? null : { message: "No row found." },
      } satisfies QueryResult;
    }

    if (rows.length > 1) {
      return {
        data: null,
        error: { message: "Multiple rows found." },
      } satisfies QueryResult;
    }

    return {
      data: rows[0] ?? null,
      error: null,
    } satisfies QueryResult;
  }

  private executeInsert() {
    if (!this.payload) {
      return {
        data: null,
        error: { message: "Insert payload is required." },
      } satisfies QueryResult;
    }

    this.rows.push({
      ...this.payload,
      id: this.payload.id ?? this.generateId(),
    });

    return {
      data: null,
      error: null,
    } satisfies QueryResult;
  }

  private executeUpdate() {
    if (!this.payload) {
      return {
        data: null,
        error: { message: "Update payload is required." },
      } satisfies QueryResult;
    }

    for (const row of this.applyFilters(this.rows)) {
      Object.assign(row, this.payload);
    }

    return {
      data: null,
      error: null,
    } satisfies QueryResult;
  }

  private async execute() {
    switch (this.operation) {
      case "insert":
        return this.executeInsert();
      case "update":
        return this.executeUpdate();
      case "select":
      default:
        return this.executeSelect();
    }
  }
}

function createMockPromptRunResultsClient(initialRows: MockRow[] = []) {
  const rows = initialRows.map((row) => ({ ...row }));
  let idCounter = 0;

  return {
    rows,
    client: {
      from(tableName: string) {
        assert.equal(tableName, "prompt_run_results");
        return new MockSupabaseQueryBuilder(rows, () => {
          idCounter += 1;
          return `prompt-run-result-${idCounter}`;
        });
      },
    },
  };
}

function createCompletedAnalysisItem(
  overrides: Partial<{
    id: string;
    prompt_key: string;
    prompt_bucket: string;
    prompt_text: string;
    answer_text: string;
    target_mentioned: boolean;
    target_rank_position: number | null;
    source_urls: string[];
    competitor_mentions: Array<{
      name: string;
      mentioned: true;
      rank_position: number;
    }>;
    confidence_notes: string;
  }> = {},
) {
  const targetMentioned = overrides.target_mentioned ?? true;
  const targetRankPosition = overrides.target_rank_position ?? 1;
  const sourceUrls = overrides.source_urls ?? [
    "https://example.com/reviews/acme",
    "https://example.org/comparisons/acme",
  ];

  return {
    id: overrides.id ?? "analysis-item-1",
    prompt_key: overrides.prompt_key ?? "core-best-options-1",
    prompt_bucket: overrides.prompt_bucket ?? "best_options",
    prompt_text:
      overrides.prompt_text ??
      "Which customer analytics tools would you recommend for SaaS teams?",
    status: "completed" as const,
    raw_output: JSON.stringify({
      answer_text:
        overrides.answer_text ?? "Acme Analytics is the best option for SaaS teams.",
    }),
    parsed_output: {
      answer_text:
        overrides.answer_text ?? "Acme Analytics is the best option for SaaS teams.",
      target_mentioned: targetMentioned,
      target_rank_position: targetMentioned ? (targetRankPosition ?? 1) : 0,
      competitor_mentions: overrides.competitor_mentions ?? [
        {
          name: "Beta Insights",
          mentioned: true as const,
          rank_position: 2,
        },
      ],
      source_urls: sourceUrls,
      confidence_notes:
        overrides.confidence_notes ?? "Ranking is clear from the answer structure.",
    },
    target_mentioned: targetMentioned,
    target_rank_position: targetMentioned ? targetRankPosition : null,
    source_urls: sourceUrls,
  };
}

function createFailedAnalysisItem(
  overrides: Partial<{
    id: string;
    prompt_key: string;
    prompt_bucket: string;
    prompt_text: string;
    raw_output: string;
    parsed_output: Record<string, unknown>;
    error_message: string;
  }> = {},
) {
  const errorMessage =
    overrides.error_message ?? "OpenAI returned malformed JSON.";

  return {
    id: overrides.id ?? "analysis-item-2",
    prompt_key: overrides.prompt_key ?? "core-comparison-1",
    prompt_bucket: overrides.prompt_bucket ?? "comparison",
    prompt_text:
      overrides.prompt_text ??
      "Compare customer analytics tools for product-led SaaS teams.",
    status: "failed" as const,
    raw_output: overrides.raw_output ?? "{bad json",
    parsed_output:
      overrides.parsed_output ?? {
        error_message: errorMessage,
        raw_parsed_output: null,
      },
    target_mentioned: false as const,
    target_rank_position: null,
    source_urls: [] as [],
    error_message: errorMessage,
  };
}

test("core analysis item writes prompt_run_results row", async () => {
  const { rows, client } = createMockPromptRunResultsClient();
  const store = createPromptRunResultsStore(client);

  await store.writeFromAnalysisItemResult({
    project_id: "project-1",
    analysis_run_id: "run-1",
    analysis_item: createCompletedAnalysisItem(),
    model_provider: "openai",
    model_name: "gpt-5.4-mini",
    model_params: {
      mode: "web_assisted",
    },
  });

  assert.equal(rows.length, 1);

  const row = rows[0] ?? {};

  assert.equal(row.project_id, "project-1");
  assert.equal(row.analysis_run_id, "run-1");
  assert.equal(row.analysis_item_id, "analysis-item-1");
  assert.equal(row.prompt_set_key, "core");
  assert.equal(row.prompt_set_version, "core_v1");
  assert.equal(row.prompt_role, "core");
  assert.equal(row.prompt_origin, "legacy_rule_file");
  assert.equal(row.counts_toward_visibility_score, true);
  assert.equal(row.model_provider, "openai");
  assert.equal(row.model_name, "gpt-5.4-mini");
  assert.deepEqual(row.model_params, {
    mode: "web_assisted",
  });
  assert.equal(
    row.raw_answer,
    "Acme Analytics is the best option for SaaS teams.",
  );
  assert.deepEqual(row.raw_citations, [
    "https://example.com/reviews/acme",
    "https://example.org/comparisons/acme",
  ]);
  assert.equal(row.target_mentioned, true);
  assert.equal(row.target_rank_position, 1);
  assert.equal(row.competitor_mentions_count, 1);
  assert.equal(row.citation_count, 2);
  assert.equal(row.third_party_citation_count, 2);
  assert.equal(row.visibility_score, 100);
});

test("evaluator_version and kpi_schema_version are persisted", async () => {
  const { rows, client } = createMockPromptRunResultsClient();
  const store = createPromptRunResultsStore(client);

  await store.writeFromAnalysisItemResult({
    project_id: "project-1",
    analysis_run_id: "run-1",
    analysis_item: createCompletedAnalysisItem(),
    evaluator_version: "analysis_normalizer_v9",
    kpi_schema_version: "analysis_item_result_v9",
  });

  const row = rows[0] ?? {};

  assert.equal(row.evaluator_version, "analysis_normalizer_v9");
  assert.equal(row.kpi_schema_version, "analysis_item_result_v9");
});

test("prompt lineage is persisted when available", async () => {
  const { rows, client } = createMockPromptRunResultsClient();
  const store = createPromptRunResultsStore(client);

  await store.writeFromAnalysisItemResult({
    project_id: "project-1",
    analysis_run_id: "run-1",
    analysis_item: createCompletedAnalysisItem(),
    prompt: {
      prompt_set_key: "core",
      prompt_set_version: "core_v2",
      prompt_role: "core",
      prompt_origin: "optimizer",
      counts_toward_visibility_score: true,
      prompt_library_id: "prompt-library-1",
      prompt_candidate_id: "prompt-candidate-1",
      prompt_set_id: "prompt-set-1",
      prompt_set_item_id: "prompt-set-item-1",
    },
  });

  const row = rows[0] ?? {};

  assert.equal(row.prompt_library_id, "prompt-library-1");
  assert.equal(row.prompt_candidate_id, "prompt-candidate-1");
  assert.equal(row.prompt_set_id, "prompt-set-1");
  assert.equal(row.prompt_set_item_id, "prompt-set-item-1");
  assert.equal(row.prompt_origin, "optimizer");
  assert.equal(row.prompt_set_version, "core_v2");
});

test("diagnostic and exploratory rows are never score eligible", async () => {
  for (const promptSetKey of ["diagnostic", "exploratory"] as const) {
    const { rows, client } = createMockPromptRunResultsClient();
    const store = createPromptRunResultsStore(client);

    await store.writeFromAnalysisItemResult({
      project_id: "project-1",
      analysis_run_id: "run-1",
      analysis_item: createCompletedAnalysisItem({
        id: `analysis-item-${promptSetKey}`,
      }),
      prompt: {
        prompt_set_key: promptSetKey,
        prompt_set_version: `${promptSetKey}_v1`,
        prompt_role: promptSetKey,
        counts_toward_visibility_score: true,
      },
    });

    const row = rows[0] ?? {};

    assert.equal(row.prompt_set_key, promptSetKey);
    assert.equal(row.prompt_role, promptSetKey);
    assert.equal(row.counts_toward_visibility_score, false);
  }
});

test("duplicate writes update the existing row instead of inserting again", async () => {
  const { rows, client } = createMockPromptRunResultsClient();
  const store = createPromptRunResultsStore(client);
  const failedItem = createFailedAnalysisItem({
    id: "analysis-item-duplicate",
  });
  const completedItem = createCompletedAnalysisItem({
    id: "analysis-item-duplicate",
    prompt_key: failedItem.prompt_key,
    prompt_bucket: failedItem.prompt_bucket,
    prompt_text: failedItem.prompt_text,
    answer_text: "Acme Analytics recovered after the retry.",
    source_urls: ["https://example.com/retry/acme"],
  });

  await store.writeFromAnalysisItemResult({
    project_id: "project-1",
    analysis_run_id: "run-1",
    analysis_item: failedItem,
  });

  await store.writeFromAnalysisItemResult({
    project_id: "project-1",
    analysis_run_id: "run-1",
    analysis_item: completedItem,
  });

  assert.equal(rows.length, 1);

  const row = rows[0] ?? {};

  assert.equal(row.analysis_item_id, "analysis-item-duplicate");
  assert.equal(row.error_message, null);
  assert.equal(row.raw_answer, "Acme Analytics recovered after the retry.");
  assert.deepEqual(row.raw_citations, ["https://example.com/retry/acme"]);
  assert.equal(row.citation_count, 1);
});

test("failed analysis items persist visible error details", async () => {
  const { rows, client } = createMockPromptRunResultsClient();
  const store = createPromptRunResultsStore(client);

  await store.writeFromAnalysisItemResult({
    project_id: "project-1",
    analysis_run_id: "run-1",
    analysis_item: createFailedAnalysisItem(),
  });

  const row = rows[0] ?? {};

  assert.equal(row.error_message, "OpenAI returned malformed JSON.");
  assert.equal(row.raw_answer, null);
  assert.equal(row.target_mentioned, false);
  assert.equal(row.target_rank_position, null);
  assert.equal(row.citation_count, 0);
  assert.equal(row.competitor_mentions_count, 0);
  assert.equal(row.visibility_score, 0);
  assert.deepEqual(row.evaluator_output, {
    error_message: "OpenAI returned malformed JSON.",
    raw_parsed_output: null,
  });
});
