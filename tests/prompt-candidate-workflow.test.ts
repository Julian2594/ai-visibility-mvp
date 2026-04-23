import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createPromptCandidateReview } from "../lib/prompt-candidate-review.ts";
import {
  buildPromptCandidateHash,
  createPromptCandidateValidator,
  preparePromptCandidateInput,
} from "../lib/prompt-candidate-validator.ts";

type TableName = "prompt_candidates" | "prompt_library" | "prompt_set_items";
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
  private operation: "select" | "insert" | "update" = "select";
  private filters: Array<{ column: string; value: unknown }> = [];
  private selectedColumns = "*";
  private payload: MockRow | MockRow[] | null = null;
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
    this.filters.push({ column, value });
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

  private ensureTimestamps(row: MockRow) {
    const timestamp = "2026-04-23T00:00:00.000Z";
    const normalizedRow =
      this.tableName === "prompt_library"
        ? this.ensurePromptLibraryDefaults(row)
        : this.tableName === "prompt_candidates"
          ? this.ensurePromptCandidateDefaults(row)
          : row;

    if (!normalizedRow.created_at) {
      normalizedRow.created_at = timestamp;
    }

    if (!normalizedRow.updated_at && this.tableName !== "prompt_set_items") {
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

  private projectSingleOrMany(rows: MockRow[]) {
    if (!this.expectsSingle) {
      return rows;
    }

    if (!rows.length) {
      return this.allowsNullSingle ? null : null;
    }

    return rows[0];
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

      this.state[this.tableName].push(row);
    }

    return {
      data: this.projectSingleOrMany(this.applyProjection(rows)),
      error: null,
    } satisfies QueryResult;
  }

  private executeUpdate() {
    const payload = (this.payload ?? {}) as MockRow;
    const matchedRows = this.applyFilters(this.state[this.tableName]);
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
      data: this.projectSingleOrMany(this.applyProjection(updatedRows)),
      error: null,
    } satisfies QueryResult;
  }

  private executeSelect() {
    return {
      data: this.projectSingleOrMany(
        this.applyProjection(this.applyFilters(this.state[this.tableName])),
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

function readFixture<TValue>(fileName: string): TValue {
  const fixturePath = path.join(
    process.cwd(),
    "tests",
    "fixtures",
    "prompt-v3",
    fileName,
  );

  return JSON.parse(readFileSync(fixturePath, "utf8")) as TValue;
}

function createValidationContext() {
  return {
    project: {
      name: "Acme Analytics",
      aliases: ["Acme"],
      website_url: "https://acmeanalytics.com",
    },
    competitors: [
      {
        name: "Qualtrics",
        aliases: [],
        website_url: "https://qualtrics.com",
      },
      {
        name: "Medallia",
        aliases: [],
        website_url: "https://medallia.com",
      },
    ],
  };
}

function createBaseGeneratedCandidate() {
  return readFixture<Record<string, unknown>>(
    "valid-generated-exploratory-prompt-candidate.json",
  );
}

function createPreparedCandidate(
  overrides: Partial<Record<string, unknown>> = {},
  metadataOverrides: {
    targeting?: Record<string, unknown>;
    leakage_signals?: Record<string, unknown>;
  } = {},
) {
  const base = createBaseGeneratedCandidate();
  const metadata = (base.metadata ?? {}) as Record<string, unknown>;

  return preparePromptCandidateInput({
    ...base,
    ...overrides,
    metadata: {
      ...metadata,
      targeting: {
        ...((metadata.targeting ?? {}) as Record<string, unknown>),
        ...(metadataOverrides.targeting ?? {}),
      },
      leakage_signals: {
        ...((metadata.leakage_signals ?? {}) as Record<string, unknown>),
        ...(metadataOverrides.leakage_signals ?? {}),
      },
    },
  });
}

function createCandidateRow(
  preparedCandidate: ReturnType<typeof createPreparedCandidate>,
  overrides: Partial<{
    id: string;
    validation_status: "pending" | "valid" | "invalid";
    review_status: "pending" | "approved" | "rejected" | "archived";
    promotion_status: "not_promoted" | "promoted" | "archived";
    rejection_reason: string | null;
    reviewed_by: string | null;
    reviewed_at: string | null;
    promoted_prompt_library_id: string | null;
    validation_errors: string[];
  }> = {},
) {
  const {
    id = "candidate-1",
    validation_status = "pending",
    review_status = "pending",
    promotion_status = "not_promoted",
    rejection_reason = null,
    reviewed_by = null,
    reviewed_at = null,
    promoted_prompt_library_id = null,
    validation_errors = [],
  } = overrides;

  return {
    id,
    ...preparedCandidate,
    validation_status,
    review_status,
    promotion_status,
    rejection_reason,
    validation_errors,
    reviewed_by,
    reviewed_at,
    promoted_prompt_library_id,
    created_at: "2026-04-23T00:00:00.000Z",
    updated_at: "2026-04-23T00:00:00.000Z",
  };
}

function createPromptLibraryRow(
  overrides: Partial<MockRow> = {},
  id = "prompt-1",
) {
  const preparedCandidate = createPreparedCandidate();

  return {
    id,
    prompt_text: preparedCandidate.candidate_text,
    prompt_hash: preparedCandidate.candidate_hash,
    sector_key: preparedCandidate.sector_key,
    target_type: preparedCandidate.target_type,
    geo_scope: preparedCandidate.geo_scope,
    geo_name: preparedCandidate.geo_name,
    language_code: preparedCandidate.language_code,
    locale: null,
    persona_key: preparedCandidate.persona_key,
    intent_stage: preparedCandidate.intent_stage,
    prompt_bucket: preparedCandidate.prompt_bucket,
    source_type: "prompt_candidate",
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
    ...overrides,
  };
}

function createEmptyState(): MockDatabaseState {
  return {
    prompt_candidates: [],
    prompt_library: [],
    prompt_set_items: [],
  };
}

test("valid candidate passes validation", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate());
  state.prompt_candidates.push(candidateRow);
  const validator = createPromptCandidateValidator(createMockSupabase(state) as never);

  const result = await validator.validateCandidate(
    candidateRow.id,
    createValidationContext(),
  );

  assert.equal(result.is_valid, true);
  assert.equal(result.candidate.validation_status, "valid");
  assert.deepEqual(result.validation_errors, []);
});

test("target brand leakage rejected", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(
    createPreparedCandidate({
      candidate_text:
        "Why do buyers compare Acme Analytics against other feedback tools before choosing a platform?",
    }),
  );
  state.prompt_candidates.push(candidateRow);
  const validator = createPromptCandidateValidator(createMockSupabase(state) as never);

  const result = await validator.validateCandidate(
    candidateRow.id,
    createValidationContext(),
  );

  assert.equal(result.is_valid, false);
  assert.match(result.validation_errors.join("\n"), /target_brand_leakage/i);
});

test("target domain leakage rejected", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(
    createPreparedCandidate({
      candidate_text:
        "Which teams look at acmeanalytics.com when comparing customer feedback software vendors?",
    }),
  );
  state.prompt_candidates.push(candidateRow);
  const validator = createPromptCandidateValidator(createMockSupabase(state) as never);

  const result = await validator.validateCandidate(
    candidateRow.id,
    createValidationContext(),
  );

  assert.equal(result.is_valid, false);
  assert.match(result.validation_errors.join("\n"), /target_domain_leakage/i);
});

test("competitor leakage rejected", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(
    createPreparedCandidate({
      candidate_text:
        "When do buyers compare Qualtrics and other feedback platforms before selecting a vendor?",
    }),
  );
  state.prompt_candidates.push(candidateRow);
  const validator = createPromptCandidateValidator(createMockSupabase(state) as never);

  const result = await validator.validateCandidate(
    candidateRow.id,
    createValidationContext(),
  );

  assert.equal(result.is_valid, false);
  assert.match(result.validation_errors.join("\n"), /competitor_brand_leakage/i);
});

test("SEO-analysis language rejected", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(
    createPreparedCandidate({
      candidate_text:
        "Which customer feedback platforms improve AI visibility and citation analysis for SaaS teams?",
    }),
  );
  state.prompt_candidates.push(candidateRow);
  const validator = createPromptCandidateValidator(createMockSupabase(state) as never);

  const result = await validator.validateCandidate(
    candidateRow.id,
    createValidationContext(),
  );

  assert.equal(result.is_valid, false);
  assert.match(result.validation_errors.join("\n"), /analysis_wording/i);
});

test("duplicate rejected", async () => {
  const state = createEmptyState();
  const preparedCandidate = createPreparedCandidate();
  const candidateRow = createCandidateRow(preparedCandidate);
  state.prompt_candidates.push(candidateRow);
  state.prompt_library.push(
    createPromptLibraryRow({
      prompt_text: preparedCandidate.candidate_text,
      prompt_hash: preparedCandidate.candidate_hash,
    }),
  );
  const validator = createPromptCandidateValidator(createMockSupabase(state) as never);

  const result = await validator.validateCandidate(
    candidateRow.id,
    createValidationContext(),
  );

  assert.equal(result.is_valid, false);
  assert.match(result.validation_errors.join("\n"), /duplicate_prompt_hash/i);
});

test("approve candidate", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate(), {
    validation_status: "valid",
  });
  state.prompt_candidates.push(candidateRow);
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  const approved = await review.approveCandidate(
    candidateRow.id,
    "reviewer@example.com",
  );

  assert.equal(approved.review_status, "approved");
  assert.equal(approved.reviewed_by, "reviewer@example.com");
  assert.equal(approved.rejection_reason, null);
});

test("reject candidate with reason", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate(), {
    validation_status: "valid",
  });
  state.prompt_candidates.push(candidateRow);
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  const rejected = await review.rejectCandidate(candidateRow.id, {
    reviewedBy: "reviewer@example.com",
    reason: "Still too close to an existing exploratory prompt.",
  });

  assert.equal(rejected.review_status, "rejected");
  assert.equal(
    rejected.rejection_reason,
    "Still too close to an existing exploratory prompt.",
  );
});

test("promote approved candidate", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate(), {
    validation_status: "valid",
    review_status: "approved",
    reviewed_by: "reviewer@example.com",
    reviewed_at: "2026-04-23T00:00:00.000Z",
  });
  state.prompt_candidates.push(candidateRow);
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  const promoted = await review.promoteCandidate(candidateRow.id);

  assert.equal(promoted.candidate.promotion_status, "promoted");
  assert.equal(promoted.promoted_prompt.source_type, "prompt_candidate");
  assert.equal(state.prompt_library.length, 1);
});

test("block invalid candidate promotion", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate(), {
    validation_status: "invalid",
    validation_errors: ["target_brand_leakage: example"],
    review_status: "approved",
    reviewed_by: "reviewer@example.com",
    reviewed_at: "2026-04-23T00:00:00.000Z",
  });
  state.prompt_candidates.push(candidateRow);
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  await assert.rejects(
    review.promoteCandidate(candidateRow.id),
    /cannot be promoted because it is not valid/i,
  );
});

test("block duplicate promotion", async () => {
  const state = createEmptyState();
  const preparedCandidate = createPreparedCandidate();
  const candidateRow = createCandidateRow(preparedCandidate, {
    validation_status: "valid",
    review_status: "approved",
    reviewed_by: "reviewer@example.com",
    reviewed_at: "2026-04-23T00:00:00.000Z",
  });
  state.prompt_candidates.push(candidateRow);
  state.prompt_library.push(
    createPromptLibraryRow({
      prompt_hash: preparedCandidate.candidate_hash,
      prompt_text: preparedCandidate.candidate_text,
    }),
  );
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  await assert.rejects(
    review.promoteCandidate(candidateRow.id),
    /already exists in prompt_library/i,
  );
});

test("promoted candidate is non-core by default", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate(), {
    validation_status: "valid",
    review_status: "approved",
    reviewed_by: "reviewer@example.com",
    reviewed_at: "2026-04-23T00:00:00.000Z",
  });
  state.prompt_candidates.push(candidateRow);
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  const promoted = await review.promoteCandidate(candidateRow.id);

  assert.equal(promoted.promoted_prompt.is_core, false);
  assert.equal(promoted.promoted_prompt.core_prompt_set_version, null);
});

test("promoted candidate does not count toward AI Visibility Score by default", async () => {
  const state = createEmptyState();
  const candidateRow = createCandidateRow(createPreparedCandidate(), {
    validation_status: "valid",
    review_status: "approved",
    reviewed_by: "reviewer@example.com",
    reviewed_at: "2026-04-23T00:00:00.000Z",
  });
  state.prompt_candidates.push(candidateRow);
  const review = createPromptCandidateReview(createMockSupabase(state) as never);

  const promoted = await review.promoteCandidate(candidateRow.id);

  assert.deepEqual(state.prompt_set_items, []);
  assert.deepEqual(
    promoted.promoted_prompt.metadata.promotion_defaults,
    {
      is_core: false,
      counts_toward_visibility_score: false,
      requires_explicit_core_set_version_workflow: true,
    },
  );
});

test("candidate hash builder stays aligned with prepared candidate defaults", () => {
  const prepared = createPreparedCandidate();

  assert.equal(
    prepared.candidate_hash,
    buildPromptCandidateHash({
      candidate_text: prepared.candidate_text,
      sector_key: prepared.sector_key,
      target_type: prepared.target_type,
      geo_scope: prepared.geo_scope,
      geo_name: prepared.geo_name,
      language_code: prepared.language_code,
      persona_key: prepared.persona_key,
      intent_stage: prepared.intent_stage,
      prompt_bucket: prepared.prompt_bucket,
    }),
  );
});
