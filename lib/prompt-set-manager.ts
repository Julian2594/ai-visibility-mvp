import type { PromptLifecycleStatus, PromptLibraryRecord, PromptRole, PromptSet, PromptSetItem, PromptSetKey, PromptSetStatus, PromptSetVersion, PromptSourceType, PromptTargetType } from "./prompt-v3-domain.ts";
import {
  PROMPT_BUCKETS,
  PROMPT_ROLES,
  PROMPT_SET_STATUSES,
  PROMPT_SET_KEYS,
  validatePromptSetVersion,
} from "./prompt-v3-domain.ts";
import { LEGACY_CORE_PROMPT_SET_VERSION } from "./prompt-rule-loader.ts";
import {
  ACTIVE_PROMPT_LIFECYCLE_STATUSES,
  createPromptLibrary,
  isPromptSelectable,
  parsePromptLibraryRecordRow,
  type PromptStorageClient,
} from "./prompt-library.ts";

type JsonObject = Record<string, unknown>;
type QueryError = { message?: string } | null;

type SupabaseMaybeSingleResult<TData> = PromiseLike<{
  data: TData | null;
  error: QueryError;
}>;

type SupabaseManyResult<TData> = PromiseLike<{
  data: TData[] | null;
  error: QueryError;
}>;

const COMPATIBLE_PROMPT_BUCKETS = [
  ...PROMPT_BUCKETS,
  "nearby_local",
  "alternatives_compare",
  "use_case",
  "urgent_availability",
  "audience_fit",
] as const;

export type PromptRunTargeting = {
  sector_key?: string | null;
  target_type?: PromptTargetType | null;
  geo_scope?: string | null;
  geo_name?: string | null;
  language_code?: string | null;
  locale?: string | null;
  prompt_buckets?: readonly PromptLibraryRecord["prompt_bucket"][];
  source_types?: readonly PromptSourceType[];
  lifecycle_statuses?: readonly PromptLifecycleStatus[];
};

export type RunPromptSelectionOptions = {
  targeting?: PromptRunTargeting;
  set_versions?: Partial<Record<PromptSetKey, PromptSetVersion>>;
};

export type CreatePromptSetInput = {
  set_key: PromptSetKey;
  set_type?: PromptRole;
  set_version: PromptSetVersion;
  name: string;
  description?: string | null;
  status?: PromptSetStatus;
  compatibility_notes?: string | null;
  selection_policy?: JsonObject;
};

export type CreatePromptSetItemInput = {
  prompt_library_id: string;
  role?: PromptRole;
  prompt_bucket?: PromptLibraryRecord["prompt_bucket"];
  counts_toward_visibility_score?: boolean;
  weight?: number;
  sort_order?: number;
};

export type FrozenRunPrompt = PromptLibraryRecord & {
  prompt_set_id: string;
  prompt_set_item_id: string;
  prompt_set_key: PromptSetKey;
  prompt_set_version: PromptSetVersion;
  prompt_role: PromptRole;
  counts_toward_visibility_score: boolean;
  weight: number;
  sort_order: number;
};

export type FrozenRunPromptPlan = {
  corePromptSet: PromptSet | null;
  diagnosticPromptSet: PromptSet | null;
  exploratoryPromptSet: PromptSet | null;
  corePrompts: readonly FrozenRunPrompt[];
  diagnosticPrompts: readonly FrozenRunPrompt[];
  exploratoryPrompts: readonly FrozenRunPrompt[];
  allPrompts: readonly FrozenRunPrompt[];
};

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

function readBoolean(value: unknown, label: string) {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }

  return value;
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

function readPositiveNumber(value: unknown, label: string) {
  const numericValue = readOptionalNumber(value, label);

  if (numericValue === null || numericValue <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }

  return numericValue;
}

function readNonNegativeInteger(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }

  return Number(value);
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

function parsePromptSetVersionForKey(
  value: unknown,
  setKey: PromptSetKey,
  label: string,
) {
  const normalized = normalizeRequiredString(value, label);

  if (!validatePromptSetVersion(normalized, setKey)) {
    throw new Error(`${label} must follow ${setKey}_v<number>.`);
  }

  return normalized as PromptSetVersion;
}

function parsePromptSetRow(value: unknown): PromptSet {
  if (!isObject(value)) {
    throw new Error("Prompt set row must be an object.");
  }

  const setKey = readRequiredLiteral(
    value.set_key,
    PROMPT_SET_KEYS,
    "Prompt set row.set_key",
  );

  return {
    id: normalizeRequiredString(value.id, "Prompt set row.id"),
    set_key: setKey,
    set_type: readRequiredLiteral(
      value.set_type,
      PROMPT_ROLES,
      "Prompt set row.set_type",
    ),
    set_version: parsePromptSetVersionForKey(
      value.set_version,
      setKey,
      "Prompt set row.set_version",
    ),
    name: normalizeRequiredString(value.name, "Prompt set row.name"),
    description: normalizeOptionalString(value.description),
    status: readRequiredLiteral(
      value.status,
      PROMPT_SET_STATUSES,
      "Prompt set row.status",
    ),
    compatibility_notes: normalizeOptionalString(value.compatibility_notes),
    selection_policy: readJsonObject(
      value.selection_policy,
      "Prompt set row.selection_policy",
    ),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt set row.created_at",
    ),
    updated_at: normalizeRequiredString(
      value.updated_at,
      "Prompt set row.updated_at",
    ),
  };
}

function parsePromptSetItemRow(value: unknown): PromptSetItem {
  if (!isObject(value)) {
    throw new Error("Prompt set item row must be an object.");
  }

  return {
    id: normalizeRequiredString(value.id, "Prompt set item row.id"),
    prompt_set_id: normalizeRequiredString(
      value.prompt_set_id,
      "Prompt set item row.prompt_set_id",
    ),
    prompt_library_id: normalizeRequiredString(
      value.prompt_library_id,
      "Prompt set item row.prompt_library_id",
    ),
    role: readRequiredLiteral(value.role, PROMPT_ROLES, "Prompt set item row.role"),
    prompt_bucket: readOptionalLiteral(
      value.prompt_bucket,
      COMPATIBLE_PROMPT_BUCKETS,
      "Prompt set item row.prompt_bucket",
    ) as PromptLibraryRecord["prompt_bucket"],
    counts_toward_visibility_score: readBoolean(
      value.counts_toward_visibility_score,
      "Prompt set item row.counts_toward_visibility_score",
    ),
    weight: readPositiveNumber(value.weight, "Prompt set item row.weight"),
    sort_order: readNonNegativeInteger(
      value.sort_order,
      "Prompt set item row.sort_order",
    ),
    created_at: normalizeRequiredString(
      value.created_at,
      "Prompt set item row.created_at",
    ),
  };
}

function freezePrompt<TValue extends FrozenRunPrompt>(value: TValue) {
  return Object.freeze({ ...value });
}

function freezePromptArray(prompts: FrozenRunPrompt[]) {
  return Object.freeze(prompts.map((prompt) => freezePrompt(prompt)));
}

function freezePromptSet(value: PromptSet | null) {
  if (!value) {
    return null;
  }

  return Object.freeze({
    ...value,
    selection_policy: Object.freeze({ ...value.selection_policy }),
  });
}

function defaultSetVersionForRun(setKey: PromptSetKey) {
  if (setKey === "core") {
    return LEGACY_CORE_PROMPT_SET_VERSION;
  }

  return null;
}

function resolveRequestedSetVersion(
  setKey: PromptSetKey,
  options: RunPromptSelectionOptions,
) {
  const requestedVersion =
    options.set_versions?.[setKey] ?? defaultSetVersionForRun(setKey);

  if (!requestedVersion) {
    return null;
  }

  if (!validatePromptSetVersion(requestedVersion, setKey)) {
    throw new Error(
      `Requested ${setKey} prompt set version must follow ${setKey}_v<number>.`,
    );
  }

  return requestedVersion;
}

export function matchesRunPromptTargeting(
  prompt: PromptLibraryRecord,
  targeting: PromptRunTargeting = {},
) {
  if (
    !isPromptSelectable(
      prompt,
      targeting.lifecycle_statuses ?? ACTIVE_PROMPT_LIFECYCLE_STATUSES,
    )
  ) {
    return false;
  }

  if (
    targeting.sector_key &&
    prompt.sector_key !== null &&
    prompt.sector_key !== targeting.sector_key
  ) {
    return false;
  }

  if (
    targeting.target_type &&
    prompt.target_type !== null &&
    prompt.target_type !== targeting.target_type
  ) {
    return false;
  }

  if (
    targeting.geo_scope &&
    prompt.geo_scope !== null &&
    prompt.geo_scope !== targeting.geo_scope
  ) {
    return false;
  }

  if (
    targeting.geo_name &&
    prompt.geo_name !== null &&
    prompt.geo_name !== targeting.geo_name
  ) {
    return false;
  }

  if (
    targeting.language_code &&
    prompt.language_code !== null &&
    prompt.language_code !== targeting.language_code
  ) {
    return false;
  }

  if (
    targeting.locale &&
    prompt.locale !== null &&
    prompt.locale !== targeting.locale
  ) {
    return false;
  }

  if (targeting.prompt_buckets?.length) {
    if (!prompt.prompt_bucket || !targeting.prompt_buckets.includes(prompt.prompt_bucket)) {
      return false;
    }
  }

  if (
    targeting.source_types?.length &&
    !targeting.source_types.includes(prompt.source_type)
  ) {
    return false;
  }

  return true;
}

export function assertOnlyCorePromptsCountTowardVisibilityScore(
  prompts: readonly Pick<
    FrozenRunPrompt,
    "counts_toward_visibility_score" | "prompt_role" | "prompt_set_key" | "prompt_hash"
  >[],
) {
  const invalidPrompt = prompts.find(
    (prompt) =>
      prompt.counts_toward_visibility_score &&
      !(prompt.prompt_set_key === "core" && prompt.prompt_role === "core"),
  );

  if (invalidPrompt) {
    throw new Error(
      `Prompt ${invalidPrompt.prompt_hash} cannot count toward AI Visibility Score because only core prompts are eligible.`,
    );
  }
}

function isFrozenRunPromptPlan(
  value: FrozenRunPromptPlan | readonly FrozenRunPrompt[],
): value is FrozenRunPromptPlan {
  return !Array.isArray(value);
}

export function getAiVisibilityScoreEligiblePrompts(
  value: FrozenRunPromptPlan | readonly FrozenRunPrompt[],
) {
  const prompts = isFrozenRunPromptPlan(value) ? value.allPrompts : value;

  return prompts.filter(
    (prompt) =>
      prompt.counts_toward_visibility_score &&
      prompt.prompt_set_key === "core" &&
      prompt.prompt_role === "core",
  );
}

async function assertCorePromptSetMembershipMutable(
  client: PromptStorageClient,
  promptSet: PromptSet,
) {
  if (!(promptSet.set_key === "core" && promptSet.status === "active")) {
    return;
  }

  const [analysisItemRows, promptRunResultRows] = await Promise.all([
    readRows(
      client
        .from("analysis_items")
        .select("id")
        .eq("prompt_set_key", promptSet.set_key)
        .eq("prompt_set_version", promptSet.set_version),
      `We could not check whether core prompt set ${promptSet.set_version} has analysis item usage.`,
    ),
    readRows(
      client
        .from("prompt_run_results")
        .select("id")
        .eq("prompt_set_key", promptSet.set_key)
        .eq("prompt_set_version", promptSet.set_version),
      `We could not check whether core prompt set ${promptSet.set_version} has prompt_run_results usage.`,
    ),
  ]);

  if (analysisItemRows.length || promptRunResultRows.length) {
    throw new Error(
      `Core prompt set ${promptSet.set_version} is immutable after it has been used. Create a new core prompt set version instead of editing ${promptSet.set_version} in place.`,
    );
  }
}

function assertPromptCompatibleWithCorePromptSet(
  promptSet: PromptSet,
  prompt: PromptLibraryRecord,
) {
  if (promptSet.set_key !== "core") {
    return;
  }

  if (!prompt.is_core) {
    throw new Error(
      `Prompt ${prompt.id} cannot be added to ${promptSet.set_key}/${promptSet.set_version} because the prompt_library row is not marked as core.`,
    );
  }

  if (prompt.core_prompt_set_version !== promptSet.set_version) {
    throw new Error(
      `Prompt ${prompt.id} must use core_prompt_set_version ${promptSet.set_version} before it can join ${promptSet.set_key}/${promptSet.set_version}.`,
    );
  }
}

export function createPromptSetManager(client: PromptStorageClient) {
  const promptLibrary = createPromptLibrary(client);

  async function getActivePromptSet(
    setKey: PromptSetKey,
    setVersion: PromptSetVersion,
  ) {
    const row = await readMaybeSingleRow(
      client
        .from("prompt_sets")
        .select("*")
        .eq("set_key", setKey)
        .eq("set_version", setVersion)
        .eq("status", "active")
        .maybeSingle(),
      `We could not read prompt set ${setKey}/${setVersion}.`,
    );

    if (!row) {
      return null;
    }

    const promptSet = parsePromptSetRow(row);

    if (promptSet.set_key !== promptSet.set_type) {
      throw new Error(
        `Prompt set ${promptSet.set_key}/${promptSet.set_version} is inconsistent because set_key and set_type do not match.`,
      );
    }

    return promptSet;
  }

  async function createPromptSet(input: CreatePromptSetInput) {
    const setType = input.set_type ?? input.set_key;
    const normalizedSetVersion = parsePromptSetVersionForKey(
      input.set_version,
      input.set_key,
      "set_version",
    );

    if (setType !== input.set_key) {
      throw new Error("Prompt sets must keep set_key and set_type aligned.");
    }

    const existingPromptSet = await readMaybeSingleRow(
      client
        .from("prompt_sets")
        .select("*")
        .eq("set_key", input.set_key)
        .eq("set_version", normalizedSetVersion)
        .maybeSingle(),
      `We could not confirm whether prompt set ${input.set_key}/${normalizedSetVersion} already exists.`,
    );

    if (existingPromptSet) {
      throw new Error(
        `Prompt set ${input.set_key}/${normalizedSetVersion} already exists.`,
      );
    }

    const row = await readSingleRow(
      client
        .from("prompt_sets")
        .insert({
          set_key: input.set_key,
          set_type: setType,
          set_version: normalizedSetVersion,
          name: normalizeRequiredString(input.name, "name"),
          description: normalizeOptionalString(input.description),
          status: readRequiredLiteral(
            input.status ?? "active",
            PROMPT_SET_STATUSES,
            "status",
          ),
          compatibility_notes: normalizeOptionalString(input.compatibility_notes),
          selection_policy: readJsonObject(input.selection_policy, "selection_policy"),
        })
        .select("*")
        .single(),
      `We could not create prompt set ${input.set_key}/${normalizedSetVersion}.`,
    );

    return parsePromptSetRow(row);
  }

  async function addPromptSetItems(
    promptSetId: string,
    items: readonly CreatePromptSetItemInput[],
  ) {
    if (!items.length) {
      return [] as PromptSetItem[];
    }

    const promptSetRow = await readMaybeSingleRow(
      client.from("prompt_sets").select("*").eq("id", promptSetId).maybeSingle(),
      `We could not read prompt set ${promptSetId}.`,
    );

    if (!promptSetRow) {
      throw new Error(`Prompt set ${promptSetId} was not found.`);
    }

    const promptSet = parsePromptSetRow(promptSetRow);
    await assertCorePromptSetMembershipMutable(client, promptSet);
    const promptLibraryIds = Array.from(
      new Set(items.map((item) => normalizeRequiredString(item.prompt_library_id, "prompt_library_id"))),
    );
    const promptLibraryRows = await readRows(
      client.from("prompt_library").select("*").in("id", promptLibraryIds),
      "We could not read prompt-library rows for prompt-set membership.",
    );
    const promptsById = new Map(
      promptLibraryRows.map((row) => {
        const prompt = parsePromptLibraryRecordRow(row);
        return [prompt.id, prompt] as const;
      }),
    );

    if (promptsById.size !== promptLibraryIds.length) {
      throw new Error("Prompt-set membership references a missing prompt-library row.");
    }

    const payload = items.map((item, index) => {
      const promptLibraryId = normalizeRequiredString(
        item.prompt_library_id,
        "prompt_library_id",
      );
      const prompt = promptsById.get(promptLibraryId);

      if (!prompt) {
        throw new Error(`Prompt ${promptLibraryId} was not found.`);
      }

      assertPromptCompatibleWithCorePromptSet(promptSet, prompt);

      const role = item.role ?? promptSet.set_type;

      if (role !== promptSet.set_type) {
        throw new Error(
          `Prompt-set item ${promptLibraryId} must use role ${promptSet.set_type}.`,
        );
      }

      const countsTowardVisibilityScore =
        item.counts_toward_visibility_score ?? false;

      if (countsTowardVisibilityScore && promptSet.set_key !== "core") {
        throw new Error(
          `Prompt-set item ${promptLibraryId} cannot count toward AI Visibility Score because ${promptSet.set_key} is not core.`,
        );
      }

      const resolvedBucket = item.prompt_bucket ?? prompt.prompt_bucket;

      if (
        item.prompt_bucket &&
        prompt.prompt_bucket &&
        item.prompt_bucket !== prompt.prompt_bucket
      ) {
        throw new Error(
          `Prompt-set item ${promptLibraryId} must keep prompt_bucket aligned with its prompt-library row.`,
        );
      }

      return {
        prompt_set_id: promptSet.id,
        prompt_library_id: promptLibraryId,
        role,
        prompt_bucket: resolvedBucket,
        counts_toward_visibility_score: countsTowardVisibilityScore,
        weight: item.weight ?? 1,
        sort_order: item.sort_order ?? index + 1,
      };
    });

    const rows = await readRows(
      client
        .from("prompt_set_items")
        .upsert(payload, { onConflict: "prompt_set_id,prompt_library_id" })
        .select("*"),
      `We could not add prompt-set items for ${promptSetId}.`,
    );

    const promptSetItems = rows.map((row) => parsePromptSetItemRow(row));
    assertOnlyCorePromptsCountTowardVisibilityScore(
      promptSetItems.map((item) => ({
        counts_toward_visibility_score: item.counts_toward_visibility_score,
        prompt_role: item.role,
        prompt_set_key: promptSet.set_key,
        prompt_hash: item.prompt_library_id,
      })),
    );

    return promptSetItems.sort(
      (left, right) =>
        left.sort_order - right.sort_order ||
        left.prompt_library_id.localeCompare(right.prompt_library_id),
    );
  }

  async function fetchPromptSetItems(promptSetId: string) {
    const rows = await readRows(
      client
        .from("prompt_set_items")
        .select("*")
        .eq("prompt_set_id", promptSetId)
        .order("sort_order", { ascending: true }),
      `We could not read prompt-set items for ${promptSetId}.`,
    );

    return rows
      .map((row) => parsePromptSetItemRow(row))
      .sort(
        (left, right) =>
          left.sort_order - right.sort_order ||
          left.prompt_library_id.localeCompare(right.prompt_library_id),
      );
  }

  async function fetchPromptSliceForRun(
    setKey: PromptSetKey,
    options: RunPromptSelectionOptions = {},
  ) {
    const setVersion = resolveRequestedSetVersion(setKey, options);

    if (!setVersion) {
      return {
        promptSet: null,
        prompts: [] as FrozenRunPrompt[],
      };
    }

    const promptSet = await getActivePromptSet(setKey, setVersion);

    if (!promptSet) {
      throw new Error(`Active prompt set ${setKey}/${setVersion} was not found.`);
    }

    const promptSetItems = await fetchPromptSetItems(promptSet.id);

    if (!promptSetItems.length) {
      return {
        promptSet,
        prompts: [] as FrozenRunPrompt[],
      };
    }

    const promptLibraryIds = Array.from(
      new Set(promptSetItems.map((item) => item.prompt_library_id)),
    );
    const promptRows = await readRows(
      client.from("prompt_library").select("*").in("id", promptLibraryIds),
      `We could not read prompt-library rows for ${setKey}/${setVersion}.`,
    );
    const promptsById = new Map(
      promptRows.map((row) => {
        const prompt = parsePromptLibraryRecordRow(row);
        return [prompt.id, prompt] as const;
      }),
    );

    if (promptsById.size !== promptLibraryIds.length) {
      throw new Error(
        `Prompt set ${setKey}/${setVersion} references missing prompt-library rows.`,
      );
    }

    const prompts = promptSetItems
      .map((item) => {
        const prompt = promptsById.get(item.prompt_library_id);

        if (!prompt) {
          throw new Error(
            `Prompt set ${setKey}/${setVersion} references missing prompt ${item.prompt_library_id}.`,
          );
        }

        const resolvedPrompt: FrozenRunPrompt = {
          ...prompt,
          prompt_bucket: item.prompt_bucket ?? prompt.prompt_bucket,
          prompt_set_id: promptSet.id,
          prompt_set_item_id: item.id,
          prompt_set_key: promptSet.set_key,
          prompt_set_version: promptSet.set_version,
          prompt_role: item.role,
          counts_toward_visibility_score: item.counts_toward_visibility_score,
          weight: item.weight,
          sort_order: item.sort_order,
        };

        return resolvedPrompt;
      })
      .filter((prompt) => matchesRunPromptTargeting(prompt, options.targeting));

    assertOnlyCorePromptsCountTowardVisibilityScore(prompts);

    return {
      promptSet,
      prompts,
    };
  }

  async function getCorePromptsForRun(options: RunPromptSelectionOptions = {}) {
    const result = await fetchPromptSliceForRun("core", options);
    return freezePromptArray(result.prompts);
  }

  async function getDiagnosticPromptsForRun(
    options: RunPromptSelectionOptions = {},
  ) {
    const result = await fetchPromptSliceForRun("diagnostic", options);
    return freezePromptArray(result.prompts);
  }

  async function getExploratoryPromptsForRun(
    options: RunPromptSelectionOptions = {},
  ) {
    const result = await fetchPromptSliceForRun("exploratory", options);
    return freezePromptArray(result.prompts);
  }

  async function assembleFrozenRunPromptPlan(
    options: RunPromptSelectionOptions = {},
  ) {
    const [core, diagnostic, exploratory] = await Promise.all([
      fetchPromptSliceForRun("core", options),
      fetchPromptSliceForRun("diagnostic", options),
      fetchPromptSliceForRun("exploratory", options),
    ]);
    const corePrompts = freezePromptArray(core.prompts);
    const diagnosticPrompts = freezePromptArray(diagnostic.prompts);
    const exploratoryPrompts = freezePromptArray(exploratory.prompts);
    const allPrompts = freezePromptArray([
      ...core.prompts,
      ...diagnostic.prompts,
      ...exploratory.prompts,
    ]);

    assertOnlyCorePromptsCountTowardVisibilityScore(allPrompts);

    return Object.freeze({
      corePromptSet: freezePromptSet(core.promptSet),
      diagnosticPromptSet: freezePromptSet(diagnostic.promptSet),
      exploratoryPromptSet: freezePromptSet(exploratory.promptSet),
      corePrompts,
      diagnosticPrompts,
      exploratoryPrompts,
      allPrompts,
    }) satisfies FrozenRunPromptPlan;
  }

  return {
    getActivePromptSet,
    createPromptSet,
    addPromptSetItems,
    getCorePromptsForRun,
    getDiagnosticPromptsForRun,
    getExploratoryPromptsForRun,
    assembleFrozenRunPromptPlan,
    getAiVisibilityScoreEligiblePrompts,
    promptLibrary,
  };
}
