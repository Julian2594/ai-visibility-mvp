import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  PromptBucket,
  PromptLifecycleStatus,
  PromptLibraryRecord,
  PromptQualityMetrics,
  PromptSetVersion,
  PromptSourceType,
  PromptTargetType,
} from "./prompt-v3-domain";
import {
  PROMPT_BUCKETS,
  PROMPT_LIFECYCLE_STATUSES,
  PROMPT_SOURCE_TYPES,
  PROMPT_TARGET_TYPES,
  validatePromptSetVersion,
} from "./prompt-v3-domain.ts";

type JsonObject = Record<string, unknown>;
type QueryError = { message?: string } | null;

export type PromptStorageClient = Pick<SupabaseClient, "from">;

export const ACTIVE_PROMPT_LIFECYCLE_STATUSES = [
  "approved",
  "active",
] as const satisfies readonly PromptLifecycleStatus[];

const COMPATIBLE_PROMPT_BUCKETS = [
  ...PROMPT_BUCKETS,
  "nearby_local",
  "alternatives_compare",
  "use_case",
  "urgent_availability",
  "audience_fit",
] as const;

export type PromptLibraryFilters = {
  sector_key?: string | null;
  target_type?: PromptTargetType | null;
  geo_scope?: string | null;
  geo_name?: string | null;
  language_code?: string | null;
  locale?: string | null;
  prompt_bucket?: PromptBucket | null;
  source_type?: PromptSourceType | readonly PromptSourceType[];
  lifecycle_statuses?: readonly PromptLifecycleStatus[];
  is_core?: boolean;
};

export type CreateApprovedPromptInput = {
  prompt_text: string;
  prompt_hash: string;
  sector_key?: string | null;
  target_type?: PromptTargetType | null;
  geo_scope?: string | null;
  geo_name?: string | null;
  language_code?: string | null;
  locale?: string | null;
  persona_key?: string | null;
  intent_stage?: string | null;
  prompt_bucket?: PromptBucket | null;
  source_type: PromptSourceType;
  lifecycle_status?: Extract<PromptLifecycleStatus, "approved" | "active">;
  is_core?: boolean;
  is_active?: boolean;
  rule_version?: string | null;
  core_prompt_set_version?: PromptSetVersion | null;
  metadata?: JsonObject;
  risk_flags?: string[];
  supersedes_prompt_id?: string | null;
};

export type UpdatePromptTextInput = {
  prompt_text: string;
  prompt_hash: string;
};

export type UpdatePromptQualityInput = Partial<PromptQualityMetrics> & {
  times_used?: number;
  last_used_at?: string | null;
};

type SupabaseMaybeSingleResult<TData> = PromiseLike<{
  data: TData | null;
  error: QueryError;
}>;

type SupabaseManyResult<TData> = PromiseLike<{
  data: TData[] | null;
  error: QueryError;
}>;

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeRequiredString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.trim();

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

function normalizePromptHash(value: unknown) {
  return normalizeRequiredString(value, "Prompt hash").toLowerCase();
}

function readBoolean(value: unknown, label: string) {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }

  return value;
}

function readNonNegativeInteger(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return Number(value);
}

function readOptionalNumber(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(numericValue)) {
    throw new Error(`${label} must be a finite number or null.`);
  }

  return numericValue;
}

function readStringArray(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return [] as string[];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  return value.map((item, index) =>
    normalizeRequiredString(item, `${label}[${index}]`),
  );
}

function readJsonObject(value: unknown, label: string) {
  if (value === null || typeof value === "undefined") {
    return {} as JsonObject;
  }

  if (!isObject(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value;
}

function readOptionalLiteral<TValue extends string>(
  value: unknown,
  allowed: readonly TValue[],
  label: string,
) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  const normalized = normalizeRequiredString(value, label) as TValue;

  if (!allowed.includes(normalized)) {
    throw new Error(`${label} must be one of: ${allowed.join(", ")}.`);
  }

  return normalized;
}

function readRequiredLiteral<TValue extends string>(
  value: unknown,
  allowed: readonly TValue[],
  label: string,
) {
  const normalized = normalizeRequiredString(value, label) as TValue;

  if (!allowed.includes(normalized)) {
    throw new Error(`${label} must be one of: ${allowed.join(", ")}.`);
  }

  return normalized;
}

function formatSupabaseError(
  fallbackMessage: string,
  error: QueryError,
) {
  return error?.message
    ? `${fallbackMessage} ${error.message}`
    : fallbackMessage;
}

async function readMaybeSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data;
}

async function readSingleRow<TData>(
  query: SupabaseMaybeSingleResult<TData>,
  fallbackMessage: string,
) {
  const data = await readMaybeSingleRow(query, fallbackMessage);

  if (!data) {
    throw new Error(fallbackMessage);
  }

  return data;
}

async function readRows<TData>(
  query: SupabaseManyResult<TData>,
  fallbackMessage: string,
) {
  const { data, error } = await query;

  if (error) {
    throw new Error(formatSupabaseError(fallbackMessage, error));
  }

  return data ?? [];
}

function validatePromptSetVersionOrNull(
  value: unknown,
  label: string,
) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  const normalized = normalizeRequiredString(value, label);

  if (!validatePromptSetVersion(normalized)) {
    throw new Error(`${label} must follow <set_key>_v<number>.`);
  }

  return normalized as PromptSetVersion;
}

function readOptionalPromptBucket(value: unknown, label: string) {
  const normalized = readOptionalLiteral(
    value,
    COMPATIBLE_PROMPT_BUCKETS,
    label,
  );

  return normalized as PromptBucket | null;
}

export function parsePromptLibraryRecordRow(value: unknown): PromptLibraryRecord {
  if (!isObject(value)) {
    throw new Error("Prompt library row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt library row.id"),
    prompt_text: normalizeRequiredString(
      value.prompt_text,
      "Prompt library row.prompt_text",
    ),
    prompt_hash: normalizePromptHash(value.prompt_hash),
    sector_key: normalizeOptionalString(value.sector_key),
    target_type: readOptionalLiteral(
      value.target_type,
      PROMPT_TARGET_TYPES,
      "Prompt library row.target_type",
    ),
    geo_scope: normalizeOptionalString(value.geo_scope),
    geo_name: normalizeOptionalString(value.geo_name),
    language_code: normalizeOptionalString(value.language_code),
    locale: normalizeOptionalString(value.locale),
    persona_key: normalizeOptionalString(value.persona_key),
    intent_stage: normalizeOptionalString(value.intent_stage),
    prompt_bucket: readOptionalPromptBucket(
      value.prompt_bucket,
      "Prompt library row.prompt_bucket",
    ),
    source_type: readRequiredLiteral(
      value.source_type,
      PROMPT_SOURCE_TYPES,
      "Prompt library row.source_type",
    ),
    lifecycle_status: readRequiredLiteral(
      value.lifecycle_status,
      PROMPT_LIFECYCLE_STATUSES,
      "Prompt library row.lifecycle_status",
    ),
    is_core: readBoolean(value.is_core, "Prompt library row.is_core"),
    is_active: readBoolean(value.is_active, "Prompt library row.is_active"),
    rule_version: normalizeOptionalString(value.rule_version),
    core_prompt_set_version: validatePromptSetVersionOrNull(
      value.core_prompt_set_version,
      "Prompt library row.core_prompt_set_version",
    ),
    quality_score: readOptionalNumber(
      value.quality_score,
      "Prompt library row.quality_score",
    ),
    relevance_score: readOptionalNumber(
      value.relevance_score,
      "Prompt library row.relevance_score",
    ),
    discrimination_score: readOptionalNumber(
      value.discrimination_score,
      "Prompt library row.discrimination_score",
    ),
    stability_score: readOptionalNumber(
      value.stability_score,
      "Prompt library row.stability_score",
    ),
    evidence_richness_score: readOptionalNumber(
      value.evidence_richness_score,
      "Prompt library row.evidence_richness_score",
    ),
    actionability_score: readOptionalNumber(
      value.actionability_score,
      "Prompt library row.actionability_score",
    ),
    times_used: readNonNegativeInteger(
      value.times_used,
      "Prompt library row.times_used",
    ),
    last_used_at: normalizeOptionalString(value.last_used_at),
    metadata: readJsonObject(value.metadata, "Prompt library row.metadata"),
    risk_flags: readStringArray(
      value.risk_flags,
      "Prompt library row.risk_flags",
    ),
    supersedes_prompt_id: normalizeOptionalString(value.supersedes_prompt_id),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt library row.created_at",
    ),
    updated_at: normalizeRequiredString(
      value.updated_at,
      "Prompt library row.updated_at",
    ),
  };
}

export function isPromptSelectable(
  prompt: Pick<PromptLibraryRecord, "is_active" | "lifecycle_status">,
  lifecycleStatuses: readonly PromptLifecycleStatus[] = ACTIVE_PROMPT_LIFECYCLE_STATUSES,
) {
  return prompt.is_active && lifecycleStatuses.includes(prompt.lifecycle_status);
}

export function matchesActivePromptFilters(
  prompt: PromptLibraryRecord,
  filters: PromptLibraryFilters = {},
) {
  if (
    !isPromptSelectable(
      prompt,
      filters.lifecycle_statuses ?? ACTIVE_PROMPT_LIFECYCLE_STATUSES,
    )
  ) {
    return false;
  }

  if (typeof filters.is_core === "boolean" && prompt.is_core !== filters.is_core) {
    return false;
  }

  if (filters.sector_key && prompt.sector_key !== filters.sector_key) {
    return false;
  }

  if (filters.target_type && prompt.target_type !== filters.target_type) {
    return false;
  }

  if (filters.geo_scope && prompt.geo_scope !== filters.geo_scope) {
    return false;
  }

  if (filters.geo_name && prompt.geo_name !== filters.geo_name) {
    return false;
  }

  if (filters.language_code && prompt.language_code !== filters.language_code) {
    return false;
  }

  if (filters.locale && prompt.locale !== filters.locale) {
    return false;
  }

  if (filters.prompt_bucket && prompt.prompt_bucket !== filters.prompt_bucket) {
    return false;
  }

  if (filters.source_type) {
    const sourceTypes = Array.isArray(filters.source_type)
      ? filters.source_type
      : [filters.source_type];

    if (!sourceTypes.includes(prompt.source_type)) {
      return false;
    }
  }

  return true;
}

function normalizeLifecycleStatusForCreate(
  value: CreateApprovedPromptInput["lifecycle_status"],
) {
  const lifecycleStatus = value ?? "approved";

  if (!["approved", "active"].includes(lifecycleStatus)) {
    throw new Error(
      "Approved prompt-library records must use lifecycle_status approved or active.",
    );
  }

  return lifecycleStatus;
}

function normalizePromptQualityUpdate(
  value: UpdatePromptQualityInput,
) {
  const payload: Record<string, unknown> = {};

  for (const field of [
    "quality_score",
    "relevance_score",
    "discrimination_score",
    "stability_score",
    "evidence_richness_score",
    "actionability_score",
  ] as const) {
    if (Object.prototype.hasOwnProperty.call(value, field)) {
      payload[field] = readOptionalNumber(value[field], field);
    }
  }

  if (Object.prototype.hasOwnProperty.call(value, "times_used")) {
    payload.times_used = readNonNegativeInteger(value.times_used, "times_used");
  }

  if (Object.prototype.hasOwnProperty.call(value, "last_used_at")) {
    payload.last_used_at = normalizeOptionalString(value.last_used_at);
  }

  return payload;
}

export function createPromptLibrary(client: PromptStorageClient) {
  async function listActiveCorePromptSetVersions(promptId: string) {
    const promptSetMembershipRows = await readRows(
      client
        .from("prompt_set_items")
        .select("prompt_set_id")
        .eq("prompt_library_id", promptId),
      `We could not read prompt-set membership for prompt ${promptId}.`,
    );
    const promptSetIds = Array.from(
      new Set(
        promptSetMembershipRows
          .flatMap((row) =>
            isObject(row)
              ? [
                  normalizeRequiredString(
                    row.prompt_set_id,
                    "Prompt-set membership row.prompt_set_id",
                  ),
                ]
              : [],
          ),
      ),
    );

    if (!promptSetIds.length) {
      return [] as string[];
    }

    const promptSetRows = await readRows(
      client
        .from("prompt_sets")
        .select("set_key, set_version, status")
        .in("id", promptSetIds),
      `We could not read prompt sets for prompt ${promptId}.`,
    );

    return Array.from(
      new Set(
        promptSetRows.flatMap((row) => {
          if (!isObject(row)) {
            return [];
          }

          const setKey = normalizeOptionalString(row.set_key);
          const setVersion = normalizeOptionalString(row.set_version);
          const status = normalizeOptionalString(row.status);

          if (setKey !== "core" || status !== "active" || !setVersion) {
            return [];
          }

          return [setVersion];
        }),
      ),
    ).sort((left, right) => left.localeCompare(right));
  }

  async function assertPromptLifecycleChangeAllowed(
    promptId: string,
    action: "archive" | "reactivate",
  ) {
    const activeCorePromptSetVersions =
      await listActiveCorePromptSetVersions(promptId);

    if (!activeCorePromptSetVersions.length) {
      return;
    }

    const actionLabel = action === "archive" ? "archived" : "reactivated";
    const versions = activeCorePromptSetVersions.join(", ");

    throw new Error(
      `Prompt ${promptId} cannot be ${actionLabel} because it belongs to active core prompt set version${activeCorePromptSetVersions.length === 1 ? "" : "s"} ${versions}. Create a new core prompt set version instead of changing an active core set in place.`,
    );
  }

  async function getPromptById(promptId: string) {
    const row = await readMaybeSingleRow(
      client.from("prompt_library").select("*").eq("id", promptId).maybeSingle(),
      `We could not read prompt ${promptId}.`,
    );

    return row ? parsePromptLibraryRecordRow(row) : null;
  }

  async function getPromptByHash(promptHash: string) {
    const row = await readMaybeSingleRow(
      client
        .from("prompt_library")
        .select("*")
        .eq("prompt_hash", normalizePromptHash(promptHash))
        .maybeSingle(),
      `We could not read prompt hash ${promptHash}.`,
    );

    return row ? parsePromptLibraryRecordRow(row) : null;
  }

  async function listActivePrompts(filters: PromptLibraryFilters = {}) {
    let query = client.from("prompt_library").select("*").eq("is_active", true);

    if (filters.sector_key) {
      query = query.eq("sector_key", filters.sector_key);
    }

    if (filters.target_type) {
      query = query.eq("target_type", filters.target_type);
    }

    if (filters.geo_scope) {
      query = query.eq("geo_scope", filters.geo_scope);
    }

    if (filters.geo_name) {
      query = query.eq("geo_name", filters.geo_name);
    }

    if (filters.language_code) {
      query = query.eq("language_code", filters.language_code);
    }

    if (filters.locale) {
      query = query.eq("locale", filters.locale);
    }

    if (filters.prompt_bucket) {
      query = query.eq("prompt_bucket", filters.prompt_bucket);
    }

    if (typeof filters.is_core === "boolean") {
      query = query.eq("is_core", filters.is_core);
    }

    if (filters.source_type) {
      const sourceTypes = Array.isArray(filters.source_type)
        ? filters.source_type
        : [filters.source_type];

      query =
        sourceTypes.length === 1
          ? query.eq("source_type", sourceTypes[0])
          : query.in("source_type", [...sourceTypes]);
    }

    if (filters.lifecycle_statuses?.length) {
      query =
        filters.lifecycle_statuses.length === 1
          ? query.eq("lifecycle_status", filters.lifecycle_statuses[0])
          : query.in("lifecycle_status", [...filters.lifecycle_statuses]);
    }

    const rows = await readRows(
      query.order("created_at", { ascending: true }),
      "We could not read active prompt-library rows.",
    );

    return rows
      .map((row) => parsePromptLibraryRecordRow(row))
      .filter((row) => matchesActivePromptFilters(row, filters));
  }

  async function assertPromptTextMutable(promptId: string) {
    const prompt = await getPromptById(promptId);

    if (!prompt) {
      throw new Error(`Prompt ${promptId} was not found.`);
    }

    if (prompt.times_used > 0 || prompt.last_used_at) {
      throw new Error("Prompt text is immutable after the prompt has been used.");
    }

    const [promptRunResults, analysisItems] = await Promise.all([
      readRows(
        client
          .from("prompt_run_results")
          .select("id")
          .eq("prompt_library_id", promptId),
        `We could not confirm whether prompt ${promptId} has prompt_run_results usage.`,
      ),
      readRows(
        client
          .from("analysis_items")
          .select("id")
          .eq("prompt_library_id", promptId),
        `We could not confirm whether prompt ${promptId} has analysis_items usage.`,
      ),
    ]);

    if (promptRunResults.length || analysisItems.length) {
      throw new Error("Prompt text is immutable after the prompt has been used.");
    }

    return prompt;
  }

  async function createApprovedPrompt(input: CreateApprovedPromptInput) {
    const promptHash = normalizePromptHash(input.prompt_hash);
    const existingPrompt = await getPromptByHash(promptHash);

    if (existingPrompt) {
      throw new Error(`Prompt hash ${promptHash} already exists in prompt_library.`);
    }

    const lifecycleStatus = normalizeLifecycleStatusForCreate(
      input.lifecycle_status,
    );
    const isCore = input.is_core ?? false;
    const payload = {
      prompt_text: normalizeRequiredString(input.prompt_text, "prompt_text"),
      prompt_hash: promptHash,
      sector_key: normalizeOptionalString(input.sector_key),
      target_type: input.target_type ?? null,
      geo_scope: normalizeOptionalString(input.geo_scope),
      geo_name: normalizeOptionalString(input.geo_name),
      language_code: normalizeOptionalString(input.language_code),
      locale: normalizeOptionalString(input.locale),
      persona_key: normalizeOptionalString(input.persona_key),
      intent_stage: normalizeOptionalString(input.intent_stage),
      prompt_bucket: input.prompt_bucket ?? null,
      source_type: readRequiredLiteral(
        input.source_type,
        PROMPT_SOURCE_TYPES,
        "source_type",
      ),
      lifecycle_status: lifecycleStatus,
      is_core: isCore,
      is_active: input.is_active ?? true,
      rule_version: normalizeOptionalString(input.rule_version),
      core_prompt_set_version:
        input.core_prompt_set_version === null ||
        typeof input.core_prompt_set_version === "undefined"
          ? null
          : validatePromptSetVersionOrNull(
              input.core_prompt_set_version,
              "core_prompt_set_version",
            ),
      quality_score: null,
      relevance_score: null,
      discrimination_score: null,
      stability_score: null,
      evidence_richness_score: null,
      actionability_score: null,
      times_used: 0,
      last_used_at: null,
      metadata: readJsonObject(input.metadata, "metadata"),
      risk_flags: readStringArray(input.risk_flags, "risk_flags"),
      supersedes_prompt_id: normalizeOptionalString(input.supersedes_prompt_id),
    };

    if (isCore && !payload.core_prompt_set_version) {
      throw new Error("Core prompt-library rows must store core_prompt_set_version.");
    }

    const row = await readSingleRow(
      client.from("prompt_library").insert(payload).select("*").single(),
      "We could not create the approved prompt-library row.",
    );

    return parsePromptLibraryRecordRow(row);
  }

  async function archivePrompt(promptId: string) {
    await assertPromptLifecycleChangeAllowed(promptId, "archive");

    const row = await readSingleRow(
      client
        .from("prompt_library")
        .update({
          lifecycle_status: "archived",
          is_active: false,
        })
        .eq("id", promptId)
        .select("*")
        .single(),
      `We could not archive prompt ${promptId}.`,
    );

    return parsePromptLibraryRecordRow(row);
  }

  async function reactivatePrompt(promptId: string) {
    await assertPromptLifecycleChangeAllowed(promptId, "reactivate");

    const row = await readSingleRow(
      client
        .from("prompt_library")
        .update({
          lifecycle_status: "active",
          is_active: true,
        })
        .eq("id", promptId)
        .select("*")
        .single(),
      `We could not reactivate prompt ${promptId}.`,
    );

    return parsePromptLibraryRecordRow(row);
  }

  async function updatePromptTextBeforeUse(
    promptId: string,
    input: UpdatePromptTextInput,
  ) {
    const currentPrompt = await assertPromptTextMutable(promptId);
    const nextPromptHash = normalizePromptHash(input.prompt_hash);
    const nextPromptText = normalizeRequiredString(input.prompt_text, "prompt_text");

    if (
      currentPrompt.prompt_text === nextPromptText &&
      currentPrompt.prompt_hash === nextPromptHash
    ) {
      return currentPrompt;
    }

    const duplicatePrompt = await getPromptByHash(nextPromptHash);

    if (duplicatePrompt && duplicatePrompt.id !== promptId) {
      throw new Error(
        `Prompt hash ${nextPromptHash} already exists in prompt_library.`,
      );
    }

    const row = await readSingleRow(
      client
        .from("prompt_library")
        .update({
          prompt_text: nextPromptText,
          prompt_hash: nextPromptHash,
        })
        .eq("id", promptId)
        .select("*")
        .single(),
      `We could not update prompt text for ${promptId}.`,
    );

    return parsePromptLibraryRecordRow(row);
  }

  async function updatePromptQualityFields(
    promptId: string,
    value: UpdatePromptQualityInput,
  ) {
    const payload = normalizePromptQualityUpdate(value);

    if (!Object.keys(payload).length) {
      const existingPrompt = await getPromptById(promptId);

      if (!existingPrompt) {
        throw new Error(`Prompt ${promptId} was not found.`);
      }

      return existingPrompt;
    }

    const row = await readSingleRow(
      client
        .from("prompt_library")
        .update(payload)
        .eq("id", promptId)
        .select("*")
        .single(),
      `We could not update prompt quality fields for ${promptId}.`,
    );

    return parsePromptLibraryRecordRow(row);
  }

  return {
    getPromptById,
    getPromptByHash,
    listActivePrompts,
    createApprovedPrompt,
    archivePrompt,
    reactivatePrompt,
    assertPromptTextMutable,
    updatePromptTextBeforeUse,
    updatePromptQualityFields,
  };
}
