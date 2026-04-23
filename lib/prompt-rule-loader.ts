import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  PromptRole,
  PromptSetKey,
  PromptSetVersion,
  PromptSourceType,
} from "./prompt-v3-domain";
import type { ProjectRecord, TargetType } from "./projects";

const PROMPT_RULES_DIR = path.join(process.cwd(), "config", "prompt-rules");
const SECTOR_RULES_DIR = path.join(PROMPT_RULES_DIR, "sectors");
const EXPECTED_PROMPT_COUNT = 10;

export const LEGACY_CORE_PROMPT_SET_KEY = "core" as const;
export const LEGACY_CORE_PROMPT_SET_VERSION = "core_v1" as const;
export const LEGACY_PROMPT_SOURCE_TYPE = "legacy_rule_file" as const;
export const LEGACY_PROMPT_LIFECYCLE_STATUS = "active" as const;

type JsonObject = Record<string, unknown>;

type PromptBucketDefinition = {
  key: string;
  count: number;
  label: string;
  description: string;
};

type BasePromptRules = {
  version: string;
  promptCount: number;
  fallbackSectorKey: string;
  geoRuleFile: string;
  globalRules: string[];
  buckets: PromptBucketDefinition[];
};

type GeoScopeDefinition = {
  key: string;
  label: string;
  phraseTemplate: string;
  fallbackTemplate?: string;
};

type GeoPromptRules = {
  geoKey: string;
  version: string;
  defaultCountry: string;
  defaultMarket: string;
  scopes: GeoScopeDefinition[];
};

type SectorPromptDefinition = {
  prompt_key: string;
  prompt_bucket: string;
  template: string;
  topic_key: string;
  topic_label: string;
  persona_key: string;
  geo_scope: string;
  intent_stage: string;
};

type SectorPromptRules = {
  sectorKey: string;
  version: string;
  fallbackCategory: string;
  genericCategoryTerms: string[];
  defaultCategoryFocus: string;
  defaultAudienceHint: string;
  defaultNeedPhrase: string;
  prompts: SectorPromptDefinition[];
};

export type PromptRuleSet = {
  version: string;
  rule_version: string;
  globalRules: string[];
  buckets: PromptBucketDefinition[];
  sectorKey: string;
  geoKey: string;
  prompts: SectorPromptDefinition[];
};

export type PromptGenerationProjectInput = Pick<
  ProjectRecord,
  "target_type" | "category" | "market" | "country" | "description"
> &
  Partial<
    Pick<
      ProjectRecord,
      | "id"
      | "name"
      | "website_url"
      | "aliases"
      | "sector_key"
      | "primary_location"
      | "service_areas"
    >
  >;

export type GeneratedPrompt = {
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
  topic_key: string;
  topic_label: string;
  persona_key: string;
  geo_scope: string;
  intent_stage: string;
  rule_version: string;
  prompt_set_key?: PromptSetKey | null;
  prompt_set_version?: PromptSetVersion | null;
  prompt_role?: PromptRole | null;
  prompt_origin?: PromptSourceType | null;
  counts_toward_visibility_score?: boolean | null;
  prompt_library_id?: string | null;
  prompt_candidate_id?: string | null;
  prompt_set_id?: string | null;
  prompt_set_item_id?: string | null;
};

export type PromptBucketLabel = Pick<
  PromptBucketDefinition,
  "key" | "label" | "description"
>;

export type LegacyCoreV1PromptLibraryRecord = {
  prompt_hash: string;
  prompt_text: string;
  sector_key: string;
  geo_scope: string;
  geo_name: string;
  persona_key: string;
  intent_stage: string;
  prompt_bucket: string;
  source_type: typeof LEGACY_PROMPT_SOURCE_TYPE;
  lifecycle_status: typeof LEGACY_PROMPT_LIFECYCLE_STATUS;
  is_core: true;
  is_active: true;
  rule_version: string;
  core_prompt_set_version: typeof LEGACY_CORE_PROMPT_SET_VERSION;
  metadata: JsonObject;
};

export type LegacyCoreV1PromptSetRecord = {
  set_key: typeof LEGACY_CORE_PROMPT_SET_KEY;
  set_type: "core";
  set_version: typeof LEGACY_CORE_PROMPT_SET_VERSION;
  name: string;
  description: string;
  status: "active";
  compatibility_notes: string;
  selection_policy: JsonObject;
};

export type LegacyCoreV1PromptSetItemRecord = {
  prompt_hash: string;
  role: "core";
  prompt_bucket: string;
  counts_toward_visibility_score: true;
  weight: 1;
  sort_order: number;
  metadata: JsonObject;
};

export type LegacyCoreV1ImportPlan = {
  promptSet: LegacyCoreV1PromptSetRecord;
  promptLibrary: LegacyCoreV1PromptLibraryRecord[];
  promptSetItems: LegacyCoreV1PromptSetItemRecord[];
  sectorKeys: string[];
  promptCount: number;
};

export type LegacyCoreV1StoredPromptSet = LegacyCoreV1PromptSetRecord & {
  id: string;
};

export type LegacyCoreV1StoredPromptLibrary = LegacyCoreV1PromptLibraryRecord & {
  id: string;
};

export type LegacyCoreV1StoredPromptSetItem = Omit<
  LegacyCoreV1PromptSetItemRecord,
  "prompt_hash"
> & {
  id: string;
  prompt_set_id: string;
  prompt_library_id: string;
};

export type LegacyCoreV1MemoryState = {
  promptSets: LegacyCoreV1StoredPromptSet[];
  promptLibrary: LegacyCoreV1StoredPromptLibrary[];
  promptSetItems: LegacyCoreV1StoredPromptSetItem[];
};

type TemplateContext = {
  audience_hint: string;
  category: string;
  category_focus: string;
  country: string;
  geo_phrase: string;
  market: string;
  need_phrase: string;
  primary_location: string;
  service_area: string;
};

const TARGET_TYPE_FALLBACK_SECTORS: Record<TargetType, string> = {
  website: "local_services",
  service: "local_services",
  product: "products",
  brand: "local_services",
};

function normalizeOptionalText(value: string | null | undefined) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length ? normalized : null;
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .map((item) => normalizeOptionalText(typeof item === "string" ? item : ""))
        .filter((item): item is string => Boolean(item)),
    ),
  );
}

function truncateWords(value: string, maxWords: number) {
  const words = value.split(/\s+/).filter(Boolean);
  return words.slice(0, maxWords).join(" ");
}

function readPromptRuleFile(relativePath: string) {
  const filePath = path.join(PROMPT_RULES_DIR, relativePath);

  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown prompt rule read error.";

    throw new Error(`Could not read prompt rule file ${relativePath}: ${message}`);
  }
}

function promptRuleFileExists(relativePath: string) {
  try {
    readFileSync(path.join(PROMPT_RULES_DIR, relativePath), "utf8");
    return true;
  } catch {
    return false;
  }
}

function readString(value: unknown, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const normalized = value.trim();

  if (!normalized.length) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function readPositiveInteger(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }

  return Number(value);
}

function readStringArray(value: unknown, label: string) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  const items = value.map((item, index) =>
    readString(item, `${label}[${index}]`),
  );

  if (!items.length) {
    throw new Error(`${label} must contain at least one string.`);
  }

  return items;
}

function validateBasePromptRules(value: unknown): BasePromptRules {
  if (!value || typeof value !== "object") {
    throw new Error("base.json must be a JSON object.");
  }

  const rules = value as Record<string, unknown>;
  const promptCount = readPositiveInteger(rules.promptCount, "base.json promptCount");

  if (promptCount !== EXPECTED_PROMPT_COUNT) {
    throw new Error(
      `Prompt engine requires exactly ${EXPECTED_PROMPT_COUNT} prompts per run, but base.json promptCount is ${promptCount}.`,
    );
  }

  if (!Array.isArray(rules.buckets) || !rules.buckets.length) {
    throw new Error("base.json buckets must be a non-empty array.");
  }

  const buckets = rules.buckets.map((value, index) => {
    if (!value || typeof value !== "object") {
      throw new Error(`base.json buckets[${index}] must be an object.`);
    }

    const bucket = value as Record<string, unknown>;

    return {
      key: readString(bucket.key, `base.json buckets[${index}].key`),
      count: readPositiveInteger(
        bucket.count,
        `base.json buckets[${index}].count`,
      ),
      label: readString(bucket.label, `base.json buckets[${index}].label`),
      description: readString(
        bucket.description,
        `base.json buckets[${index}].description`,
      ),
    } satisfies PromptBucketDefinition;
  });

  const totalBucketCount = buckets.reduce((sum, bucket) => sum + bucket.count, 0);

  if (totalBucketCount !== promptCount) {
    throw new Error(
      `base.json bucket counts sum to ${totalBucketCount}, but promptCount is ${promptCount}.`,
    );
  }

  return {
    version: readString(rules.version, "base.json version"),
    promptCount,
    fallbackSectorKey: readString(
      rules.fallbackSectorKey,
      "base.json fallbackSectorKey",
    ),
    geoRuleFile: readString(rules.geoRuleFile, "base.json geoRuleFile"),
    globalRules: readStringArray(rules.globalRules, "base.json globalRules"),
    buckets,
  };
}

function validateGeoPromptRules(value: unknown): GeoPromptRules {
  if (!value || typeof value !== "object") {
    throw new Error("Geo rule file must be a JSON object.");
  }

  const rules = value as Record<string, unknown>;

  if (!Array.isArray(rules.scopes) || !rules.scopes.length) {
    throw new Error("Geo rule file scopes must be a non-empty array.");
  }

  const scopes = rules.scopes.map((value, index) => {
    if (!value || typeof value !== "object") {
      throw new Error(`Geo rule scopes[${index}] must be an object.`);
    }

    const scope = value as Record<string, unknown>;

    return {
      key: readString(scope.key, `Geo scopes[${index}].key`),
      label: readString(scope.label, `Geo scopes[${index}].label`),
      phraseTemplate: readString(
        scope.phraseTemplate,
        `Geo scopes[${index}].phraseTemplate`,
      ),
      fallbackTemplate:
        normalizeOptionalText(
          typeof scope.fallbackTemplate === "string" ? scope.fallbackTemplate : null,
        ) ?? undefined,
    } satisfies GeoScopeDefinition;
  });

  return {
    geoKey: readString(rules.geoKey, "Geo rule file geoKey"),
    version: readString(rules.version, "Geo rule file version"),
    defaultCountry: readString(
      rules.defaultCountry,
      "Geo rule file defaultCountry",
    ),
    defaultMarket: readString(rules.defaultMarket, "Geo rule file defaultMarket"),
    scopes,
  };
}

function validateSectorPromptRules(
  value: unknown,
  fileName: string,
  baseRules: BasePromptRules,
  geoRules: GeoPromptRules,
): SectorPromptRules {
  if (!value || typeof value !== "object") {
    throw new Error(`${fileName} must be a JSON object.`);
  }

  const rules = value as Record<string, unknown>;
  const allowedBuckets = new Set(baseRules.buckets.map((bucket) => bucket.key));
  const allowedGeoScopes = new Set(geoRules.scopes.map((scope) => scope.key));

  if (!Array.isArray(rules.prompts) || !rules.prompts.length) {
    throw new Error(`${fileName} prompts must be a non-empty array.`);
  }

  const prompts = rules.prompts.map((value, index) => {
    if (!value || typeof value !== "object") {
      throw new Error(`${fileName} prompts[${index}] must be an object.`);
    }

    const prompt = value as Record<string, unknown>;
    const promptBucket = readString(
      prompt.prompt_bucket,
      `${fileName} prompts[${index}].prompt_bucket`,
    );
    const geoScope = readString(
      prompt.geo_scope,
      `${fileName} prompts[${index}].geo_scope`,
    );

    if (!allowedBuckets.has(promptBucket)) {
      throw new Error(
        `${fileName} prompts[${index}].prompt_bucket must match a base.json bucket.`,
      );
    }

    if (!allowedGeoScopes.has(geoScope)) {
      throw new Error(
        `${fileName} prompts[${index}].geo_scope must match a scope in the geo rule file.`,
      );
    }

    return {
      prompt_key: readString(
        prompt.prompt_key,
        `${fileName} prompts[${index}].prompt_key`,
      ),
      prompt_bucket: promptBucket,
      template: readString(prompt.template, `${fileName} prompts[${index}].template`),
      topic_key: readString(
        prompt.topic_key,
        `${fileName} prompts[${index}].topic_key`,
      ),
      topic_label: readString(
        prompt.topic_label,
        `${fileName} prompts[${index}].topic_label`,
      ),
      persona_key: readString(
        prompt.persona_key,
        `${fileName} prompts[${index}].persona_key`,
      ),
      geo_scope: geoScope,
      intent_stage: readString(
        prompt.intent_stage,
        `${fileName} prompts[${index}].intent_stage`,
      ),
    } satisfies SectorPromptDefinition;
  });

  if (prompts.length !== baseRules.promptCount) {
    throw new Error(
      `${fileName} must define exactly ${baseRules.promptCount} prompts.`,
    );
  }

  const promptKeySet = new Set<string>();
  const promptCountByBucket = new Map<string, number>();

  for (const prompt of prompts) {
    if (promptKeySet.has(prompt.prompt_key)) {
      throw new Error(`${fileName} contains a duplicate prompt_key: ${prompt.prompt_key}`);
    }

    promptKeySet.add(prompt.prompt_key);
    promptCountByBucket.set(
      prompt.prompt_bucket,
      (promptCountByBucket.get(prompt.prompt_bucket) ?? 0) + 1,
    );
  }

  for (const bucket of baseRules.buckets) {
    const actualCount = promptCountByBucket.get(bucket.key) ?? 0;

    if (actualCount !== bucket.count) {
      throw new Error(
        `${fileName} must define ${bucket.count} prompts for bucket ${bucket.key}, but found ${actualCount}.`,
      );
    }
  }

  return {
    sectorKey: readString(rules.sectorKey, `${fileName} sectorKey`),
    version: readString(rules.version, `${fileName} version`),
    fallbackCategory: readString(
      rules.fallbackCategory,
      `${fileName} fallbackCategory`,
    ),
    genericCategoryTerms: readStringArray(
      rules.genericCategoryTerms,
      `${fileName} genericCategoryTerms`,
    ),
    defaultCategoryFocus: readString(
      rules.defaultCategoryFocus,
      `${fileName} defaultCategoryFocus`,
    ),
    defaultAudienceHint: readString(
      rules.defaultAudienceHint,
      `${fileName} defaultAudienceHint`,
    ),
    defaultNeedPhrase: readString(
      rules.defaultNeedPhrase,
      `${fileName} defaultNeedPhrase`,
    ),
    prompts,
  };
}

function getBasePromptRules() {
  return validateBasePromptRules(readPromptRuleFile("base.json"));
}

function getGeoPromptRules(baseRules: BasePromptRules) {
  return validateGeoPromptRules(readPromptRuleFile(baseRules.geoRuleFile));
}

function getSectorPromptRulesByFileName(
  fileName: string,
  baseRules: BasePromptRules,
  geoRules: GeoPromptRules,
) {
  return validateSectorPromptRules(
    readPromptRuleFile(`sectors/${fileName}`),
    `sectors/${fileName}`,
    baseRules,
    geoRules,
  );
}

function resolveFallbackSectorKey(
  project: PromptGenerationProjectInput,
  baseRules: BasePromptRules,
) {
  return TARGET_TYPE_FALLBACK_SECTORS[project.target_type] ?? baseRules.fallbackSectorKey;
}

function getSectorPromptRules(
  project: PromptGenerationProjectInput,
  baseRules: BasePromptRules,
  geoRules: GeoPromptRules,
) {
  const requestedSectorKey = normalizeOptionalText(project.sector_key);
  const requestedRelativePath = requestedSectorKey
    ? `sectors/${requestedSectorKey}.json`
    : null;
  const fallbackSectorKey = resolveFallbackSectorKey(project, baseRules);
  const resolvedSectorKey =
    requestedRelativePath && promptRuleFileExists(requestedRelativePath)
      ? requestedSectorKey
      : fallbackSectorKey;
  const sectorFileName = `${resolvedSectorKey}.json`;

  return getSectorPromptRulesByFileName(sectorFileName, baseRules, geoRules);
}

function getRuleVersion(
  baseRules: BasePromptRules,
  sectorRules: SectorPromptRules,
  geoRules: GeoPromptRules,
) {
  return `${baseRules.version}|sector:${sectorRules.sectorKey}@${sectorRules.version}|geo:${geoRules.geoKey}@${geoRules.version}`;
}

function cutAtSeparators(value: string, separators: string[]) {
  const lowerValue = value.toLowerCase();
  let cutIndex = value.length;

  for (const separator of separators) {
    const index = lowerValue.indexOf(separator);

    if (index > 0 && index < cutIndex) {
      cutIndex = index;
    }
  }

  return value.slice(0, cutIndex).trim();
}

function inferCategoryFromDescription(description: string | null | undefined) {
  const normalized = normalizeOptionalText(description);

  if (!normalized) {
    return null;
  }

  const candidate = cutAtSeparators(normalized, [
    " for ",
    " with ",
    " that ",
    ",",
    ";",
    ".",
  ])
    .replace(/^(?:an?|the)\s+/i, "")
    .trim();

  return candidate ? truncateWords(candidate, 6) : null;
}

function inferAudienceFromDescription(description: string | null | undefined) {
  const normalized = normalizeOptionalText(description);

  if (!normalized) {
    return null;
  }

  const lowerDescription = normalized.toLowerCase();
  const forIndex = lowerDescription.indexOf(" for ");

  if (forIndex === -1) {
    return null;
  }

  const afterFor = normalized.slice(forIndex + " for ".length).trim();
  const candidate = cutAtSeparators(afterFor, [" that ", " who ", ",", ";", "."])
    .replace(/^(?:an?|the)\s+/i, "")
    .trim();

  return candidate ? truncateWords(candidate, 7) : null;
}

function buildDescriptionSnippet(description: string | null | undefined) {
  const normalized = normalizeOptionalText(description);

  if (!normalized) {
    return null;
  }

  const snippet = cutAtSeparators(normalized, [
    " who ",
    " that ",
    " with ",
    ".",
    ";",
  ]).replace(/^(?:an?|the)\s+/i, "");

  return snippet ? truncateWords(snippet, 8) : null;
}

function looksLikeNeedPhrase(value: string) {
  return !/\b(brand|business|clinic|partner|product|program|provider|restaurant|service)\b/i.test(
    value,
  );
}

function decapitalizeIfSafe(value: string) {
  const [firstWord] = value.split(/\s+/, 1);

  if (!firstWord || /^[A-Z0-9-]{2,}$/.test(firstWord)) {
    return value;
  }

  return value.charAt(0).toLowerCase() + value.slice(1);
}

function normalizeCompareText(value: string | null | undefined) {
  return normalizeOptionalText(value)?.toLowerCase().replace(/[^a-z0-9]+/g, " ") ?? "";
}

function isDuplicateHint(value: string, candidates: Array<string | null | undefined>) {
  const normalizedValue = normalizeCompareText(value);

  if (!normalizedValue) {
    return true;
  }

  return candidates.some((candidate) => {
    const normalizedCandidate = normalizeCompareText(candidate);
    return (
      normalizedCandidate.length > 0 &&
      (normalizedCandidate === normalizedValue ||
        normalizedCandidate.includes(normalizedValue) ||
        normalizedValue.includes(normalizedCandidate))
    );
  });
}

function looksLikeAudience(value: string) {
  return /\b(agencies|brands|business|businesses|buyers|children|company|customers|families|founders|kids|operators|parents|patients|people|professionals|restaurants|shoppers|smes|students|teams|users)\b/i.test(
    value,
  );
}

function resolveCategory(
  project: PromptGenerationProjectInput,
  sectorRules: SectorPromptRules,
) {
  return (
    normalizeOptionalText(project.category) ??
    inferCategoryFromDescription(project.description) ??
    sectorRules.fallbackCategory
  );
}

function isGenericCategory(category: string, sectorRules: SectorPromptRules) {
  const normalizedCategory = normalizeCompareText(category);
  return sectorRules.genericCategoryTerms.some((term) => {
    const normalizedTerm = normalizeCompareText(term);
    return normalizedTerm === normalizedCategory;
  });
}

function resolveCountry(
  project: PromptGenerationProjectInput,
  geoRules: GeoPromptRules,
) {
  return normalizeOptionalText(project.country) ?? geoRules.defaultCountry;
}

function resolveMarket(
  project: PromptGenerationProjectInput,
  geoRules: GeoPromptRules,
) {
  return normalizeOptionalText(project.market) ?? geoRules.defaultMarket;
}

function resolveCategoryFocus(
  sectorRules: SectorPromptRules,
  category: string,
  market: string,
) {
  if (!isGenericCategory(category, sectorRules)) {
    return decapitalizeIfSafe(category);
  }

  if (!isDuplicateHint(market, [category, sectorRules.fallbackCategory])) {
    return decapitalizeIfSafe(market);
  }

  return sectorRules.defaultCategoryFocus;
}

function resolveAudienceHint(
  project: PromptGenerationProjectInput,
  sectorRules: SectorPromptRules,
  market: string,
) {
  const inferredAudience = inferAudienceFromDescription(project.description);

  if (inferredAudience) {
    return decapitalizeIfSafe(inferredAudience);
  }

  if (looksLikeAudience(market)) {
    return decapitalizeIfSafe(market);
  }

  return sectorRules.defaultAudienceHint;
}

function resolveNeedPhrase(
  project: PromptGenerationProjectInput,
  sectorRules: SectorPromptRules,
  category: string,
  categoryFocus: string,
) {
  const descriptionSnippet = buildDescriptionSnippet(project.description);

  if (
    descriptionSnippet &&
    looksLikeNeedPhrase(descriptionSnippet) &&
    !isDuplicateHint(descriptionSnippet, [
      category,
      categoryFocus,
      sectorRules.defaultNeedPhrase,
    ])
  ) {
    return decapitalizeIfSafe(descriptionSnippet);
  }

  if (!isDuplicateHint(categoryFocus, [sectorRules.defaultCategoryFocus])) {
    return decapitalizeIfSafe(categoryFocus);
  }

  return sectorRules.defaultNeedPhrase;
}

function resolvePrimaryLocation(
  project: PromptGenerationProjectInput,
  country: string,
  serviceAreas: string[],
) {
  return normalizeOptionalText(project.primary_location) ?? serviceAreas[0] ?? country;
}

function resolveServiceArea(
  country: string,
  primaryLocation: string,
  serviceAreas: string[],
) {
  const preferredServiceArea = serviceAreas.find(
    (serviceArea) =>
      normalizeCompareText(serviceArea) !== normalizeCompareText(primaryLocation),
  );

  if (preferredServiceArea) {
    return preferredServiceArea;
  }

  if (normalizeCompareText(primaryLocation) !== normalizeCompareText(country)) {
    return primaryLocation;
  }

  return country;
}

function renderTemplate(template: string, context: TemplateContext) {
  return template.replace(
    /\{(audience_hint|category|category_focus|country|geo_phrase|market|need_phrase|primary_location|service_area)\}/g,
    (_, key: keyof TemplateContext) => context[key],
  );
}

function resolveGeoPhrase(
  geoScope: string,
  geoRules: GeoPromptRules,
  context: Pick<TemplateContext, "country" | "primary_location" | "service_area">,
) {
  const scope = geoRules.scopes.find((candidate) => candidate.key === geoScope);

  if (!scope) {
    throw new Error(`Unsupported geo scope: ${geoScope}`);
  }

  const primaryLocationSpecific =
    normalizeCompareText(context.primary_location) !==
    normalizeCompareText(context.country);
  const serviceAreaSpecific =
    normalizeCompareText(context.service_area) !== normalizeCompareText(context.country);

  let template = scope.phraseTemplate;

  if (scope.key === "near_me" && !primaryLocationSpecific && scope.fallbackTemplate) {
    template = scope.fallbackTemplate;
  }

  if (
    scope.key === "district_area" &&
    !serviceAreaSpecific &&
    scope.fallbackTemplate
  ) {
    template = scope.fallbackTemplate;
  }

  return renderTemplate(template, {
    audience_hint: "",
    category: "",
    category_focus: "",
    country: context.country,
    geo_phrase: "",
    market: "",
    need_phrase: "",
    primary_location: context.primary_location,
    service_area: context.service_area,
  });
}

function cleanPromptText(value: string) {
  let normalized = value.replace(/\s+/g, " ").replace(/\s+([,?.!])/g, "$1").trim();

  if (!/[?!.]$/.test(normalized)) {
    normalized = `${normalized}?`;
  }

  return normalized;
}

function normalizePromptTemplate(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeHashValue(value: string | null | undefined) {
  return normalizeOptionalText(value)?.toLowerCase() ?? null;
}

export function buildLegacyCoreV1PromptHash(prompt: {
  prompt_text: string;
  sector_key: string;
  prompt_bucket: string;
  geo_scope: string;
  geo_name: string;
  persona_key: string;
  intent_stage: string;
  core_prompt_set_version?: string | null;
}) {
  const payload = {
    core_prompt_set_version:
      normalizeHashValue(prompt.core_prompt_set_version) ??
      LEGACY_CORE_PROMPT_SET_VERSION,
    prompt_text: normalizePromptTemplate(prompt.prompt_text),
    sector_key: normalizeHashValue(prompt.sector_key),
    prompt_bucket: normalizeHashValue(prompt.prompt_bucket),
    geo_scope: normalizeHashValue(prompt.geo_scope),
    geo_name: normalizeHashValue(prompt.geo_name),
    persona_key: normalizeHashValue(prompt.persona_key),
    intent_stage: normalizeHashValue(prompt.intent_stage),
    source_type: LEGACY_PROMPT_SOURCE_TYPE,
  };

  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function buildLegacyPromptMetadata({
  baseRules,
  geoRules,
  sectorRules,
  prompt,
}: {
  baseRules: BasePromptRules;
  geoRules: GeoPromptRules;
  sectorRules: SectorPromptRules;
  prompt: SectorPromptDefinition;
}) {
  return {
    compatibility_preserving_legacy_core_v1: true,
    prompt_key: prompt.prompt_key,
    topic_key: prompt.topic_key,
    topic_label: prompt.topic_label,
    legacy_import_source: {
      source_type: LEGACY_PROMPT_SOURCE_TYPE,
      base_rule_file: "config/prompt-rules/base.json",
      geo_rule_file: `config/prompt-rules/${baseRules.geoRuleFile}`,
      sector_rule_file: `config/prompt-rules/sectors/${sectorRules.sectorKey}.json`,
      base_rule_version: baseRules.version,
      geo_key: geoRules.geoKey,
      geo_rule_version: geoRules.version,
      sector_key: sectorRules.sectorKey,
      sector_rule_version: sectorRules.version,
      imported_prompt_set_version: LEGACY_CORE_PROMPT_SET_VERSION,
    },
  } satisfies JsonObject;
}

export function loadLegacyCoreV1RuleCatalog() {
  const baseRules = getBasePromptRules();
  const geoRules = getGeoPromptRules(baseRules);
  const sectorRules = readdirSync(SECTOR_RULES_DIR)
    .filter((fileName) => fileName.endsWith(".json"))
    .sort((left, right) => left.localeCompare(right))
    .map((fileName) => getSectorPromptRulesByFileName(fileName, baseRules, geoRules));

  return {
    baseRules,
    geoRules,
    sectorRules,
  };
}

export function getPromptRulesForProject(
  project: PromptGenerationProjectInput,
): PromptRuleSet {
  const baseRules = getBasePromptRules();
  const geoRules = getGeoPromptRules(baseRules);
  const sectorRules = getSectorPromptRules(project, baseRules, geoRules);

  return {
    version: baseRules.version,
    rule_version: getRuleVersion(baseRules, sectorRules, geoRules),
    globalRules: [...baseRules.globalRules],
    buckets: baseRules.buckets.map((bucket) => ({ ...bucket })),
    sectorKey: sectorRules.sectorKey,
    geoKey: geoRules.geoKey,
    prompts: sectorRules.prompts.map((prompt) => ({ ...prompt })),
  };
}

function createPromptGenerationInputForTargetType(
  targetType: TargetType,
): PromptGenerationProjectInput {
  return {
    target_type: targetType,
    category: null,
    market: null,
    country: null,
    description: null,
  };
}

export function getPromptRulesForTargetType(targetType: TargetType): PromptRuleSet {
  return getPromptRulesForProject(
    createPromptGenerationInputForTargetType(targetType),
  );
}

export function getPromptInstructionsForProject(
  project: PromptGenerationProjectInput,
) {
  return [...getPromptRulesForProject(project).globalRules];
}

export function getPromptInstructionsForTargetType(targetType: TargetType) {
  return getPromptInstructionsForProject(
    createPromptGenerationInputForTargetType(targetType),
  );
}

export function getPromptBucketLabels(): PromptBucketLabel[] {
  return getBasePromptRules().buckets.map(({ key, label, description }) => ({
    key,
    label,
    description,
  }));
}

export function generatePromptsForProject(
  project: PromptGenerationProjectInput,
): GeneratedPrompt[] {
  const baseRules = getBasePromptRules();
  const geoRules = getGeoPromptRules(baseRules);
  const sectorRules = getSectorPromptRules(project, baseRules, geoRules);
  const serviceAreas = normalizeStringArray(project.service_areas);
  const country = resolveCountry(project, geoRules);
  const market = resolveMarket(project, geoRules);
  const category = resolveCategory(project, sectorRules);
  const categoryFocus = resolveCategoryFocus(sectorRules, category, market);
  const audienceHint = resolveAudienceHint(project, sectorRules, market);
  const needPhrase = resolveNeedPhrase(project, sectorRules, category, categoryFocus);
  const primaryLocation = resolvePrimaryLocation(project, country, serviceAreas);
  const serviceArea = resolveServiceArea(country, primaryLocation, serviceAreas);
  const ruleVersion = getRuleVersion(baseRules, sectorRules, geoRules);

  const prompts = sectorRules.prompts.map((prompt) => {
    const geoPhrase = resolveGeoPhrase(prompt.geo_scope, geoRules, {
      country,
      primary_location: primaryLocation,
      service_area: serviceArea,
    });

    const promptText = cleanPromptText(
      renderTemplate(prompt.template, {
        audience_hint: audienceHint,
        category,
        category_focus: categoryFocus,
        country,
        geo_phrase: geoPhrase,
        market,
        need_phrase: needPhrase,
        primary_location: primaryLocation,
        service_area: serviceArea,
      }),
    );

    return {
      prompt_key: prompt.prompt_key,
      prompt_bucket: prompt.prompt_bucket,
      prompt_text: promptText,
      topic_key: prompt.topic_key,
      topic_label: prompt.topic_label,
      persona_key: prompt.persona_key,
      geo_scope: prompt.geo_scope,
      intent_stage: prompt.intent_stage,
      rule_version: ruleVersion,
      prompt_set_key: LEGACY_CORE_PROMPT_SET_KEY,
      prompt_set_version: LEGACY_CORE_PROMPT_SET_VERSION,
      prompt_role: "core",
      prompt_origin: LEGACY_PROMPT_SOURCE_TYPE,
      counts_toward_visibility_score: true,
      prompt_library_id: null,
      prompt_candidate_id: null,
      prompt_set_id: null,
      prompt_set_item_id: null,
    } satisfies GeneratedPrompt;
  });

  if (prompts.length !== EXPECTED_PROMPT_COUNT) {
    throw new Error(
      `Prompt engine generated ${prompts.length} prompts, but ${EXPECTED_PROMPT_COUNT} are required.`,
    );
  }

  return prompts;
}

export function prepareLegacyCoreV1ImportPlan(): LegacyCoreV1ImportPlan {
  const { baseRules, geoRules, sectorRules } = loadLegacyCoreV1RuleCatalog();
  const promptSet: LegacyCoreV1PromptSetRecord = {
    set_key: LEGACY_CORE_PROMPT_SET_KEY,
    set_type: "core",
    set_version: LEGACY_CORE_PROMPT_SET_VERSION,
    name: "Legacy Core V1",
    description:
      "Compatibility-preserving legacy core prompt set imported from the sector and Singapore geo JSON rule files.",
    status: "active",
    compatibility_notes:
      "Preserves the historical 10-prompt sector packs as reusable prompt-library records so AI Visibility Score stays comparable during the V3 rollout.",
    selection_policy: {
      source: LEGACY_PROMPT_SOURCE_TYPE,
      visibility_score_scope: "core_only",
      deterministic_order: true,
      sector_selection: "rule_file_scaffold",
      geo_selection: geoRules.geoKey,
    },
  };

  const promptLibrary: LegacyCoreV1PromptLibraryRecord[] = [];
  const promptSetItems: LegacyCoreV1PromptSetItemRecord[] = [];
  let sortOrder = 0;

  for (const sectorRule of sectorRules) {
    const ruleVersion = getRuleVersion(baseRules, sectorRule, geoRules);

    for (const prompt of sectorRule.prompts) {
      const promptText = normalizePromptTemplate(prompt.template);
      const promptHash = buildLegacyCoreV1PromptHash({
        prompt_text: promptText,
        sector_key: sectorRule.sectorKey,
        prompt_bucket: prompt.prompt_bucket,
        geo_scope: prompt.geo_scope,
        geo_name: geoRules.geoKey,
        persona_key: prompt.persona_key,
        intent_stage: prompt.intent_stage,
      });

      promptLibrary.push({
        prompt_hash: promptHash,
        prompt_text: promptText,
        sector_key: sectorRule.sectorKey,
        geo_scope: prompt.geo_scope,
        geo_name: geoRules.geoKey,
        persona_key: prompt.persona_key,
        intent_stage: prompt.intent_stage,
        prompt_bucket: prompt.prompt_bucket,
        source_type: LEGACY_PROMPT_SOURCE_TYPE,
        lifecycle_status: LEGACY_PROMPT_LIFECYCLE_STATUS,
        is_core: true,
        is_active: true,
        rule_version: ruleVersion,
        core_prompt_set_version: LEGACY_CORE_PROMPT_SET_VERSION,
        metadata: buildLegacyPromptMetadata({
          baseRules,
          geoRules,
          sectorRules: sectorRule,
          prompt,
        }),
      });

      sortOrder += 1;

      promptSetItems.push({
        prompt_hash: promptHash,
        role: "core",
        prompt_bucket: prompt.prompt_bucket,
        counts_toward_visibility_score: true,
        weight: 1,
        sort_order: sortOrder,
        metadata: {
          sector_key: sectorRule.sectorKey,
          prompt_key: prompt.prompt_key,
        },
      });
    }
  }

  return {
    promptSet,
    promptLibrary,
    promptSetItems,
    sectorKeys: sectorRules.map((sectorRule) => sectorRule.sectorKey),
    promptCount: promptLibrary.length,
  };
}

export function applyLegacyCoreV1ImportPlan(
  state: Partial<LegacyCoreV1MemoryState> = {},
  plan = prepareLegacyCoreV1ImportPlan(),
): LegacyCoreV1MemoryState {
  const nextState: LegacyCoreV1MemoryState = {
    promptSets: [...(state.promptSets ?? [])],
    promptLibrary: [...(state.promptLibrary ?? [])],
    promptSetItems: [...(state.promptSetItems ?? [])],
  };

  let promptSet = nextState.promptSets.find(
    (row) =>
      row.set_key === plan.promptSet.set_key &&
      row.set_version === plan.promptSet.set_version,
  );

  if (!promptSet) {
    promptSet = {
      id: `prompt-set:${plan.promptSet.set_key}:${plan.promptSet.set_version}`,
      ...plan.promptSet,
    };
    nextState.promptSets.push(promptSet);
  }

  const promptLibraryIdByHash = new Map(
    nextState.promptLibrary.map((row) => [row.prompt_hash, row.id]),
  );

  for (const prompt of plan.promptLibrary) {
    if (promptLibraryIdByHash.has(prompt.prompt_hash)) {
      continue;
    }

    const storedPrompt: LegacyCoreV1StoredPromptLibrary = {
      id: `prompt:${prompt.prompt_hash}`,
      ...prompt,
    };

    nextState.promptLibrary.push(storedPrompt);
    promptLibraryIdByHash.set(prompt.prompt_hash, storedPrompt.id);
  }

  const existingSetItemKeys = new Set(
    nextState.promptSetItems.map(
      (row) => `${row.prompt_set_id}:${row.prompt_library_id}`,
    ),
  );

  for (const item of plan.promptSetItems) {
    const promptLibraryId = promptLibraryIdByHash.get(item.prompt_hash);

    if (!promptLibraryId) {
      throw new Error(`Missing prompt library row for hash ${item.prompt_hash}.`);
    }

    const setItemIdentity = `${promptSet.id}:${promptLibraryId}`;

    if (existingSetItemKeys.has(setItemIdentity)) {
      continue;
    }

    nextState.promptSetItems.push({
      id: `prompt-set-item:${promptSet.id}:${promptLibraryId}`,
      prompt_set_id: promptSet.id,
      prompt_library_id: promptLibraryId,
      role: item.role,
      prompt_bucket: item.prompt_bucket,
      counts_toward_visibility_score: item.counts_toward_visibility_score,
      weight: item.weight,
      sort_order: item.sort_order,
      metadata: item.metadata,
    });
    existingSetItemKeys.add(setItemIdentity);
  }

  nextState.promptSetItems.sort(
    (left, right) =>
      left.sort_order - right.sort_order ||
      left.prompt_library_id.localeCompare(right.prompt_library_id),
  );

  return nextState;
}

type PromptSetRow = {
  id: string;
  set_key: string;
  set_version: string;
};

type PromptLibraryRow = {
  id: string;
  prompt_hash: string;
};

export async function seedLegacyCoreV1PromptLibrary(
  supabase: SupabaseClient,
  plan = prepareLegacyCoreV1ImportPlan(),
) {
  const { data: promptSetRow, error: promptSetError } = await supabase
    .from("prompt_sets")
    .upsert([plan.promptSet], { onConflict: "set_key,set_version" })
    .select("id, set_key, set_version")
    .single();

  if (promptSetError || !promptSetRow) {
    throw new Error("We could not seed the legacy core_v1 prompt set.");
  }

  const { data: promptLibraryRows, error: promptLibraryError } = await supabase
    .from("prompt_library")
    .upsert(plan.promptLibrary, { onConflict: "prompt_hash" })
    .select("id, prompt_hash");

  if (promptLibraryError || !promptLibraryRows?.length) {
    throw new Error("We could not seed the legacy core_v1 prompt library.");
  }

  const promptLibraryIdByHash = new Map(
    (promptLibraryRows as PromptLibraryRow[]).map((row) => [row.prompt_hash, row.id]),
  );

  const promptSetItems = plan.promptSetItems.map((item) => {
    const promptLibraryId = promptLibraryIdByHash.get(item.prompt_hash);

    if (!promptLibraryId) {
      throw new Error(`Missing prompt library row for hash ${item.prompt_hash}.`);
    }

    return {
      prompt_set_id: (promptSetRow as PromptSetRow).id,
      prompt_library_id: promptLibraryId,
      role: item.role,
      prompt_bucket: item.prompt_bucket,
      counts_toward_visibility_score: item.counts_toward_visibility_score,
      weight: item.weight,
      sort_order: item.sort_order,
    };
  });

  const { error: promptSetItemsError } = await supabase
    .from("prompt_set_items")
    .upsert(promptSetItems, { onConflict: "prompt_set_id,prompt_library_id" });

  if (promptSetItemsError) {
    throw new Error("We could not seed the legacy core_v1 prompt set items.");
  }

  return {
    promptSetId: (promptSetRow as PromptSetRow).id,
    promptSetKey: plan.promptSet.set_key,
    promptSetVersion: plan.promptSet.set_version,
    promptCount: plan.promptLibrary.length,
    promptSetItemCount: plan.promptSetItems.length,
  };
}
