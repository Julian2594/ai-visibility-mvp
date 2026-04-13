import { readFileSync } from "node:fs";
import path from "node:path";

import type { ProjectRecord, TargetType } from "./projects";

const PROMPT_RULES_DIR = path.join(process.cwd(), "config", "prompt-rules");
const EXPECTED_PROMPT_COUNT = 8;

type PromptBucketDefinition = {
  key: string;
  count: number;
  templates: string[];
};

type BasePromptRules = {
  version: string;
  promptCount: number;
  globalRules: string[];
  buckets: PromptBucketDefinition[];
};

type TargetPromptRules = {
  defaultAudience: string;
  defaultUseCases: string[];
  extraRules: string[];
};

export type PromptRuleSet = BasePromptRules & TargetPromptRules;

export type PromptGenerationProjectInput = Pick<
  ProjectRecord,
  "target_type" | "category" | "market" | "country" | "description"
> &
  Partial<Pick<ProjectRecord, "id" | "name" | "website_url" | "aliases">>;

export type GeneratedPrompt = {
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
  rule_version: string;
};

const RULE_FILES_BY_TARGET_TYPE: Record<TargetType, string> = {
  website: "website.json",
  service: "service.json",
  product: "product.json",
  brand: "brand.json",
};

const CATEGORY_FALLBACKS: Record<TargetType, string> = {
  website: "websites",
  service: "services",
  product: "products",
  brand: "brands",
};

type TemplateContext = {
  audience: string;
  category: string;
  country: string;
  market: string;
  use_case: string;
};

function normalizeOptionalText(value: string | null | undefined) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length ? normalized : null;
}

function truncateWords(value: string, maxWords: number) {
  const words = value.split(/\s+/).filter(Boolean);
  return words.slice(0, maxWords).join(" ");
}

function dedupeNonEmpty(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(
      values
        .map((value) => normalizeOptionalText(value))
        .filter((value): value is string => Boolean(value)),
    ),
  );
}

function decapitalizeIfSafe(value: string) {
  const [firstWord] = value.split(/\s+/, 1);

  if (!firstWord || /^[A-Z0-9-]{2,}$/.test(firstWord)) {
    return value;
  }

  return value.charAt(0).toLowerCase() + value.slice(1);
}

function singularizeCategory(value: string) {
  const words = value.split(/\s+/).filter(Boolean);

  if (!words.length) {
    return value;
  }

  const lastWord = words[words.length - 1];

  if (/ies$/i.test(lastWord) && lastWord.length > 3) {
    words[words.length - 1] = `${lastWord.slice(0, -3)}y`;
    return words.join(" ");
  }

  if (/s$/i.test(lastWord) && !/ss$/i.test(lastWord)) {
    words[words.length - 1] = lastWord.slice(0, -1);
  }

  return words.join(" ");
}

function readPromptRuleFile(fileName: string) {
  const filePath = path.join(PROMPT_RULES_DIR, fileName);

  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown prompt rule read error.";

    throw new Error(`Could not read prompt rule file ${fileName}: ${message}`);
  }
}

function readString(
  value: unknown,
  label: string,
  {
    minLength = 1,
    integer = false,
  }: {
    minLength?: number;
    integer?: boolean;
  } = {},
) {
  if (typeof value === "string") {
    const normalized = value.trim();

    if (normalized.length < minLength) {
      throw new Error(`${label} must be a non-empty string.`);
    }

    return normalized;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`${label} must be a finite number.`);
    }

    if (integer && !Number.isInteger(value)) {
      throw new Error(`${label} must be an integer.`);
    }

    return String(value);
  }

  throw new Error(`${label} is missing or invalid.`);
}

function readNumber(value: unknown, label: string) {
  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }

  return Number(value);
}

function readStringArray(value: unknown, label: string) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }

  const normalized = value.map((item, index) =>
    readString(item, `${label}[${index}]`),
  );

  if (!normalized.length) {
    throw new Error(`${label} must contain at least one string.`);
  }

  return normalized;
}

function validateBucket(value: unknown, index: number): PromptBucketDefinition {
  if (!value || typeof value !== "object") {
    throw new Error(`base.json buckets[${index}] must be an object.`);
  }

  const bucket = value as Record<string, unknown>;

  return {
    key: readString(bucket.key, `base.json buckets[${index}].key`),
    count: readNumber(bucket.count, `base.json buckets[${index}].count`),
    templates: readStringArray(
      bucket.templates,
      `base.json buckets[${index}].templates`,
    ),
  };
}

function validateBasePromptRules(value: unknown): BasePromptRules {
  if (!value || typeof value !== "object") {
    throw new Error("base.json must be a JSON object.");
  }

  const rules = value as Record<string, unknown>;
  const promptCount = readNumber(rules.promptCount, "base.json promptCount");

  if (promptCount !== EXPECTED_PROMPT_COUNT) {
    throw new Error(
      `Prompt engine requires exactly ${EXPECTED_PROMPT_COUNT} prompts per run, but base.json promptCount is ${promptCount}.`,
    );
  }

  if (!Array.isArray(rules.buckets) || !rules.buckets.length) {
    throw new Error("base.json buckets must be a non-empty array.");
  }

  const buckets = rules.buckets.map((bucket, index) => validateBucket(bucket, index));
  const bucketKeys = new Set<string>();

  for (const bucket of buckets) {
    if (bucketKeys.has(bucket.key)) {
      throw new Error(`base.json buckets contain a duplicate key: ${bucket.key}`);
    }

    bucketKeys.add(bucket.key);
  }

  const bucketPromptCount = buckets.reduce((total, bucket) => total + bucket.count, 0);

  if (bucketPromptCount !== promptCount) {
    throw new Error(
      `base.json bucket counts sum to ${bucketPromptCount}, but promptCount is ${promptCount}.`,
    );
  }

  return {
    version: readString(rules.version, "base.json version"),
    promptCount,
    globalRules: readStringArray(rules.globalRules, "base.json globalRules"),
    buckets,
  };
}

function validateTargetPromptRules(
  value: unknown,
  fileName: string,
): TargetPromptRules {
  if (!value || typeof value !== "object") {
    throw new Error(`${fileName} must be a JSON object.`);
  }

  const rules = value as Record<string, unknown>;

  return {
    defaultAudience: readString(
      rules.defaultAudience,
      `${fileName} defaultAudience`,
    ),
    defaultUseCases: readStringArray(
      rules.defaultUseCases,
      `${fileName} defaultUseCases`,
    ),
    extraRules: readStringArray(rules.extraRules, `${fileName} extraRules`),
  };
}

export function getPromptRulesForTargetType(targetType: TargetType): PromptRuleSet {
  const baseRules = validateBasePromptRules(readPromptRuleFile("base.json"));
  const targetFileName = RULE_FILES_BY_TARGET_TYPE[targetType];

  if (!targetFileName) {
    throw new Error(`Unsupported target type: ${targetType}`);
  }

  const targetRules = validateTargetPromptRules(
    readPromptRuleFile(targetFileName),
    targetFileName,
  );

  return {
    version: baseRules.version,
    promptCount: baseRules.promptCount,
    globalRules: [...baseRules.globalRules],
    buckets: baseRules.buckets.map((bucket) => ({
      ...bucket,
      templates: [...bucket.templates],
    })),
    defaultAudience: targetRules.defaultAudience,
    defaultUseCases: [...targetRules.defaultUseCases],
    extraRules: [...targetRules.extraRules],
  };
}

export function getPromptInstructionsForTargetType(targetType: TargetType) {
  const rules = getPromptRulesForTargetType(targetType);
  return [...rules.globalRules, ...rules.extraRules];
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

  if (!candidate) {
    return null;
  }

  return truncateWords(candidate, 6);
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
  const candidate = cutAtSeparators(afterFor, [
    " that ",
    " who ",
    ",",
    ";",
    ".",
  ])
    .replace(/^(?:an?|the)\s+/i, "")
    .trim();

  if (!candidate) {
    return null;
  }

  return truncateWords(candidate, 6);
}

function isLikelyAudience(value: string) {
  return /\b(agencies|brands|business|businesses|buyers|companies|company|customers|developers|ecommerce|enterprises|founders|marketers|organizations|parents|people|professionals|restaurants|runners|schools|small businesses|startups|stores|students|teams|travelers|travellers|users)\b/i.test(
    value,
  );
}

function resolveCategory(project: PromptGenerationProjectInput) {
  return (
    normalizeOptionalText(project.category) ??
    inferCategoryFromDescription(project.description) ??
    CATEGORY_FALLBACKS[project.target_type]
  );
}

function resolveAudience(
  project: PromptGenerationProjectInput,
  rules: PromptRuleSet,
) {
  const inferredAudience = inferAudienceFromDescription(project.description);

  if (inferredAudience && isLikelyAudience(inferredAudience)) {
    return decapitalizeIfSafe(inferredAudience);
  }

  return rules.defaultAudience;
}

function resolveMarket(project: PromptGenerationProjectInput) {
  const market = normalizeOptionalText(project.market);

  if (market) {
    return market;
  }

  const country = normalizeOptionalText(project.country);

  if (country) {
    return `${country} market`;
  }

  return "the broader market";
}

function resolveCountry(project: PromptGenerationProjectInput) {
  return normalizeOptionalText(project.country) ?? "my country";
}

function buildUseCases(
  project: PromptGenerationProjectInput,
  rules: PromptRuleSet,
  category: string,
) {
  const descriptionCategory = inferCategoryFromDescription(project.description);

  return dedupeNonEmpty([
    descriptionCategory
      ? `choosing the right ${decapitalizeIfSafe(descriptionCategory)}`
      : null,
    ...rules.defaultUseCases,
    `comparing ${category}`,
  ]);
}

function formatUseCaseForTemplate(template: string, useCase: string) {
  if (!template.includes("needs {use_case}")) {
    return useCase;
  }

  if (useCase.startsWith("finding ")) {
    return `to find ${useCase.slice("finding ".length)}`;
  }

  if (useCase.startsWith("hiring ")) {
    return `to hire ${useCase.slice("hiring ".length)}`;
  }

  if (useCase.startsWith("choosing ")) {
    return `to choose ${useCase.slice("choosing ".length)}`;
  }

  if (useCase.startsWith("comparing ")) {
    return `to compare ${useCase.slice("comparing ".length)}`;
  }

  return useCase;
}

function renderTemplate(template: string, context: TemplateContext) {
  return template.replace(
    /\{(audience|category|country|market|use_case)\}/g,
    (_, key: keyof TemplateContext) => context[key],
  );
}

function cleanPromptText(
  promptText: string,
  category: string,
  targetType: TargetType,
) {
  let normalized = promptText
    .replace(/\s+/g, " ")
    .replace(/\boptions options\b/gi, "options");

  if (normalized.includes("tools or brands")) {
    if (targetType === "brand" || /\bbrand\b/i.test(category)) {
      normalized = normalized.replace(/\btools or brands\b/gi, "brands");
      normalized = normalized.replace(/\bbrand brands\b/gi, "brands");
    } else if (/\bservice\b/i.test(category)) {
      normalized = normalized.replace(/\btools or brands\b/gi, "providers");
    } else {
      normalized = normalized.replace(/\btools or brands\b/gi, "options");
    }
  }

  return normalized.trim();
}

export function generatePromptsForProject(
  project: PromptGenerationProjectInput,
): GeneratedPrompt[] {
  const rules = getPromptRulesForTargetType(project.target_type);
  const category = singularizeCategory(resolveCategory(project));
  const audience = resolveAudience(project, rules);
  const market = resolveMarket(project);
  const country = resolveCountry(project);
  const useCases = buildUseCases(project, rules, category);
  const prompts: GeneratedPrompt[] = [];
  let useCaseIndex = 0;

  for (const bucket of rules.buckets) {
    for (let promptIndex = 0; promptIndex < bucket.count; promptIndex += 1) {
      const template = bucket.templates[promptIndex % bucket.templates.length];
      const useCase =
        useCases[useCaseIndex % useCases.length] ?? rules.defaultUseCases[0];

      const promptText = cleanPromptText(
        renderTemplate(template, {
          audience,
          category,
          country,
          market,
          use_case: formatUseCaseForTemplate(template, useCase),
        }),
        category,
        project.target_type,
      );

      prompts.push({
        prompt_key: `${bucket.key}_${promptIndex + 1}`,
        prompt_bucket: bucket.key,
        prompt_text: promptText,
        rule_version: rules.version,
      });

      if (bucket.key === "use_case") {
        useCaseIndex += 1;
      }
    }
  }

  if (prompts.length !== EXPECTED_PROMPT_COUNT) {
    throw new Error(
      `Prompt engine generated ${prompts.length} prompts, but ${EXPECTED_PROMPT_COUNT} are required.`,
    );
  }

  return prompts;
}
