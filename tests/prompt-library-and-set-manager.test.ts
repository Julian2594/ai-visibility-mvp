import assert from "node:assert/strict";
import test from "node:test";

import { prepareLegacyCoreV1ImportPlan } from "../lib/prompt-rule-loader.ts";
import { createPromptLibrary } from "../lib/prompt-library.ts";
import {
  createPromptSetManager,
  getAiVisibilityScoreEligiblePrompts,
} from "../lib/prompt-set-manager.ts";

type TableName =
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
      Object.fromEntries(
        columns.map((column) => [column, row[column]]),
      ),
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

  private projectResult(rows: MockRow[]) {
    return this.projectSingleOrMany(this.applyProjection(this.sortRows(rows)));
  }

  private projectSingleOrMany(rows: MockRow[]) {
    if (!this.expectsSingle) {
      return rows;
    }

    if (!rows.length) {
      return this.allowsNullSingle ? null : null;
    }

    if (rows.length > 1 && !this.allowsNullSingle) {
      return rows[0];
    }

    return rows[0];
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
    plan,
    state: {
      prompt_library: promptLibraryRows,
      prompt_sets: promptSetRows,
      prompt_set_items: promptSetItemRows,
      prompt_run_results: [],
      analysis_items: [],
    } satisfies MockDatabaseState,
  };
}

test("fetch active core_v1 prompt set", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptSetManager = createPromptSetManager(supabase as never);

  const promptSet = await promptSetManager.getActivePromptSet("core", "core_v1");

  assert.ok(promptSet);
  assert.equal(promptSet.set_key, "core");
  assert.equal(promptSet.set_version, "core_v1");
  assert.equal(promptSet.status, "active");
});

test("assemble core prompt plan", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptSetManager = createPromptSetManager(supabase as never);

  const promptPlan = await promptSetManager.assembleFrozenRunPromptPlan({
    targeting: {
      sector_key: "local_services",
      geo_name: "singapore",
    },
  });

  assert.equal(promptPlan.corePrompts.length, 10);
  assert.equal(promptPlan.diagnosticPrompts.length, 0);
  assert.equal(promptPlan.exploratoryPrompts.length, 0);
  assert.equal(
    promptPlan.corePrompts.every((prompt) => prompt.sector_key === "local_services"),
    true,
  );
  assert.equal(
    promptPlan.corePrompts.every((prompt) => prompt.prompt_set_version === "core_v1"),
    true,
  );
  assert.deepEqual(
    getAiVisibilityScoreEligiblePrompts(promptPlan).map((prompt) => prompt.id),
    promptPlan.corePrompts.map((prompt) => prompt.id),
  );
});

test("prompt library persistence round-trips approved prompts", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const createdPrompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Which CRM platforms give service teams the clearest renewal-risk view?",
    prompt_hash: "persisted-hash-1",
    sector_key: "local_services",
    target_type: "service",
    geo_scope: "country",
    geo_name: "singapore",
    language_code: "en",
    locale: "en-SG",
    persona_key: "ops_lead",
    intent_stage: "consideration",
    prompt_bucket: "comparison",
    source_type: "manual_seed",
    metadata: {
      created_for: "qa-regression-suite",
    },
    risk_flags: ["manual_reviewed"],
  });

  const promptById = await promptLibrary.getPromptById(createdPrompt.id);
  const promptByHash = await promptLibrary.getPromptByHash(createdPrompt.prompt_hash);
  const activePrompts = await promptLibrary.listActivePrompts({
    sector_key: "local_services",
    target_type: "service",
    geo_name: "singapore",
    prompt_bucket: "comparison",
    source_type: "manual_seed",
  });

  assert.ok(promptById);
  assert.ok(promptByHash);
  assert.equal(promptById?.id, createdPrompt.id);
  assert.equal(promptByHash?.id, createdPrompt.id);
  assert.equal(activePrompts.some((prompt) => prompt.id === createdPrompt.id), true);
  assert.deepEqual(promptById?.metadata, {
    created_for: "qa-regression-suite",
  });
  assert.deepEqual(promptById?.risk_flags, ["manual_reviewed"]);
});

test("diagnostic prompts are excluded from AI Visibility Score helper", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const promptSetManager = createPromptSetManager(supabase as never);
  const diagnosticPrompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Which providers should be ruled out before buying CRM software?",
    prompt_hash: "diagnostic-hash-1",
    sector_key: "local_services",
    geo_name: "singapore",
    prompt_bucket: "comparison",
    source_type: "manual_seed",
  });
  const diagnosticSet = await promptSetManager.createPromptSet({
    set_key: "diagnostic",
    set_version: "diagnostic_v1",
    name: "Diagnostic V1",
    status: "active",
  });

  await promptSetManager.addPromptSetItems(diagnosticSet.id, [
    {
      prompt_library_id: diagnosticPrompt.id,
      counts_toward_visibility_score: false,
      sort_order: 1,
    },
  ]);

  const promptPlan = await promptSetManager.assembleFrozenRunPromptPlan({
    targeting: {
      sector_key: "local_services",
      geo_name: "singapore",
    },
    set_versions: {
      core: "core_v1",
      diagnostic: "diagnostic_v1",
    },
  });

  assert.equal(promptPlan.corePrompts.length, 10);
  assert.equal(promptPlan.diagnosticPrompts.length, 1);
  assert.equal(promptPlan.diagnosticPromptSet?.set_key, "diagnostic");
  assert.equal(promptPlan.diagnosticPromptSet?.set_version, "diagnostic_v1");
  assert.equal(getAiVisibilityScoreEligiblePrompts(promptPlan).length, 10);
  assert.equal(
    getAiVisibilityScoreEligiblePrompts(promptPlan).some(
      (prompt) => prompt.prompt_set_key === "diagnostic",
    ),
    false,
  );
});

test("exploratory prompts are excluded from AI Visibility Score helper", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const promptSetManager = createPromptSetManager(supabase as never);
  const exploratoryPrompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "What niche buying questions reveal hidden delivery-risk concerns?",
    prompt_hash: "exploratory-hash-1",
    sector_key: "local_services",
    geo_name: "singapore",
    prompt_bucket: "urgent_need",
    source_type: "manual_seed",
  });
  const exploratorySet = await promptSetManager.createPromptSet({
    set_key: "exploratory",
    set_version: "exploratory_v1",
    name: "Exploratory V1",
    status: "active",
  });

  await promptSetManager.addPromptSetItems(exploratorySet.id, [
    {
      prompt_library_id: exploratoryPrompt.id,
      counts_toward_visibility_score: false,
      sort_order: 1,
    },
  ]);

  const promptPlan = await promptSetManager.assembleFrozenRunPromptPlan({
    targeting: {
      sector_key: "local_services",
      geo_name: "singapore",
    },
    set_versions: {
      core: "core_v1",
      exploratory: "exploratory_v1",
    },
  });

  assert.equal(promptPlan.corePrompts.length, 10);
  assert.equal(promptPlan.exploratoryPrompts.length, 1);
  assert.equal(promptPlan.exploratoryPromptSet?.set_key, "exploratory");
  assert.equal(promptPlan.exploratoryPromptSet?.set_version, "exploratory_v1");
  assert.equal(getAiVisibilityScoreEligiblePrompts(promptPlan).length, 10);
  assert.equal(
    getAiVisibilityScoreEligiblePrompts(promptPlan).some(
      (prompt) => prompt.prompt_set_key === "exploratory",
    ),
    false,
  );
});

test("prompt text cannot be changed after use", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const prompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Who are the safest payroll vendors for a small agency?",
    prompt_hash: "immutable-hash-1",
    source_type: "manual_seed",
    sector_key: "local_services",
    geo_name: "singapore",
    prompt_bucket: "best_options",
  });

  state.prompt_run_results.push({
    id: "run-result-1",
    prompt_library_id: prompt.id,
  });

  await assert.rejects(
    promptLibrary.updatePromptTextBeforeUse(prompt.id, {
      prompt_text: "Who are the fastest payroll vendors for a small agency?",
      prompt_hash: "immutable-hash-2",
    }),
    /immutable after the prompt has been used/i,
  );
});

test("archive and reactivate lifecycle work", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const prompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Which B2B helpdesk tools are easiest to roll out?",
    prompt_hash: "archive-hash-1",
    source_type: "manual_seed",
    prompt_bucket: "best_options",
  });

  const archivedPrompt = await promptLibrary.archivePrompt(prompt.id);
  const reactivatedPrompt = await promptLibrary.reactivatePrompt(prompt.id);

  assert.equal(archivedPrompt.lifecycle_status, "archived");
  assert.equal(archivedPrompt.is_active, false);
  assert.equal(reactivatedPrompt.lifecycle_status, "active");
  assert.equal(reactivatedPrompt.is_active, true);
});

test("active core prompt-set members cannot be archived or reactivated in place", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const corePromptId = String(state.prompt_library[0]?.id ?? "");

  assert.notEqual(corePromptId, "");

  await assert.rejects(
    promptLibrary.archivePrompt(corePromptId),
    /active core prompt set version/i,
  );

  const corePrompt = state.prompt_library.find((row) => row.id === corePromptId);

  assert.ok(corePrompt);

  if (corePrompt) {
    corePrompt.lifecycle_status = "archived";
    corePrompt.is_active = false;
  }

  await assert.rejects(
    promptLibrary.reactivatePrompt(corePromptId),
    /active core prompt set version/i,
  );
});

test("used core prompt sets cannot be edited in place", async () => {
  const { state } = createLegacyCoreV1State();
  state.analysis_items.push({
    id: "analysis-item-core-used-1",
    prompt_set_key: "core",
    prompt_set_version: "core_v1",
  });

  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const promptSetManager = createPromptSetManager(supabase as never);
  const newCorePrompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Which service platforms have the most reliable uptime evidence?",
    prompt_hash: "core-used-immutable-hash-1",
    source_type: "manual_seed",
    is_core: true,
    core_prompt_set_version: "core_v1",
    prompt_bucket: "trust_reviews",
  });

  await assert.rejects(
    promptSetManager.addPromptSetItems("prompt-set-core-v1", [
      {
        prompt_library_id: newCorePrompt.id,
        counts_toward_visibility_score: true,
        sort_order: 999,
      },
    ]),
    /immutable after it has been used/i,
  );
});

test("core prompt sets reject non-core and mismatched-version prompt-library rows", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const promptSetManager = createPromptSetManager(supabase as never);
  const coreV2 = await promptSetManager.createPromptSet({
    set_key: "core",
    set_version: "core_v2",
    name: "Core V2",
    status: "draft",
  });
  const nonCorePrompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Which onboarding suites feel easiest for a lean ops team?",
    prompt_hash: "core-version-guard-non-core-1",
    source_type: "manual_seed",
    prompt_bucket: "best_options",
  });
  const coreV1Prompt = await promptLibrary.createApprovedPrompt({
    prompt_text: "Which analytics suites keep executive reporting the clearest?",
    prompt_hash: "core-version-guard-core-v1-1",
    source_type: "manual_seed",
    is_core: true,
    core_prompt_set_version: "core_v1",
    prompt_bucket: "comparison",
  });

  await assert.rejects(
    promptSetManager.addPromptSetItems(coreV2.id, [
      {
        prompt_library_id: nonCorePrompt.id,
        counts_toward_visibility_score: true,
        sort_order: 1,
      },
    ]),
    /not marked as core/i,
  );

  await assert.rejects(
    promptSetManager.addPromptSetItems(coreV2.id, [
      {
        prompt_library_id: coreV1Prompt.id,
        counts_toward_visibility_score: true,
        sort_order: 1,
      },
    ]),
    /must use core_prompt_set_version core_v2/i,
  );
});

test("duplicate prompt hash is blocked consistently", async () => {
  const { state } = createLegacyCoreV1State();
  const supabase = createMockSupabase(state);
  const promptLibrary = createPromptLibrary(supabase as never);
  const duplicateHash = state.prompt_library[0]?.prompt_hash;

  assert.equal(typeof duplicateHash, "string");

  await assert.rejects(
    promptLibrary.createApprovedPrompt({
      prompt_text: "This prompt should never be inserted.",
      prompt_hash: duplicateHash as string,
      source_type: "manual_seed",
    }),
    /already exists in prompt_library/i,
  );
});
