export const TARGET_TYPE_OPTIONS = [
  { value: "website", label: "Website" },
  { value: "service", label: "Service" },
  { value: "product", label: "Product" },
  { value: "brand", label: "Brand" },
] as const;

export type TargetType = (typeof TARGET_TYPE_OPTIONS)[number]["value"];

export type ProjectFormValues = {
  target_type: TargetType;
  name: string;
  website_url: string;
  category: string;
  market: string;
  country: string;
  description: string;
  aliases: string;
};

export type ProjectRecord = {
  id: string;
  target_type: TargetType;
  name: string;
  website_url: string | null;
  sector_key?: string | null;
  category: string | null;
  market: string | null;
  country: string | null;
  primary_location?: string | null;
  service_areas?: string[] | null;
  description: string | null;
  aliases: string[];
  created_at?: string;
  updated_at?: string;
};

export type CompetitorRecord = {
  id: string;
  name: string;
  website_url: string | null;
  aliases: string[];
  created_at: string;
  updated_at?: string;
};

export type CompetitorSuggestion = {
  name: string;
  website_url: string | null;
  reason: string;
  confidence: "high" | "medium" | "low";
};

export type CompetitorSuggestionResponse = {
  suggestions: CompetitorSuggestion[];
};

export type FieldErrors<TFields extends string> = Partial<Record<TFields, string>>;

export function getDefaultProjectFormValues(
  project?: Partial<ProjectRecord>,
): ProjectFormValues {
  return {
    target_type: project?.target_type ?? "website",
    name: project?.name ?? "",
    website_url: project?.website_url ?? "",
    category: project?.category ?? "",
    market: project?.market ?? "",
    country: project?.country ?? "",
    description: project?.description ?? "",
    aliases: formatAliasesInput(project?.aliases),
  };
}

export function formatAliasesInput(aliases: string[] | null | undefined) {
  return (aliases ?? []).join("\n");
}

export function parseAliasesInput(value: string) {
  return Array.from(
    new Set(
      value
        .split(/\r?\n|,/)
        .map((alias) => alias.trim())
        .filter(Boolean),
    ),
  );
}

function normalizeText(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

function normalizeOptionalText(value: unknown) {
  const normalized = normalizeText(value);
  return normalized.length ? normalized : null;
}

function tryNormalizeUrl(value: unknown) {
  const normalized = normalizeText(value);

  if (!normalized) {
    return { value: null, error: null as string | null };
  }

  const candidates = normalized.includes("://")
    ? [normalized]
    : [`https://${normalized}`];

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);

      if (!["http:", "https:"].includes(parsed.protocol)) {
        continue;
      }

      return { value: parsed.toString(), error: null as string | null };
    } catch {
      continue;
    }
  }

  return {
    value: null,
    error: "Enter a valid website URL, like https://example.com.",
  };
}

export function validateProjectPayload(payload: Partial<ProjectFormValues>) {
  const errors: FieldErrors<keyof ProjectFormValues> = {};
  const targetType = normalizeText(payload.target_type);
  const name = normalizeText(payload.name);
  const websiteResult = tryNormalizeUrl(payload.website_url);

  if (!TARGET_TYPE_OPTIONS.some((option) => option.value === targetType)) {
    errors.target_type = "Choose a target type.";
  }

  if (!name) {
    errors.name = "Project name is required.";
  }

  if (websiteResult.error) {
    errors.website_url = websiteResult.error;
  }

  if (Object.keys(errors).length) {
    return { data: null, errors };
  }

  return {
    data: {
      target_type: targetType as TargetType,
      name,
      website_url: websiteResult.value,
      category: normalizeOptionalText(payload.category),
      market: normalizeOptionalText(payload.market),
      country: normalizeOptionalText(payload.country),
      description: normalizeOptionalText(payload.description),
      aliases: parseAliasesInput(payload.aliases ?? ""),
    },
    errors: null,
  };
}

export function validateCompetitorPayload(payload: {
  name?: string;
  website_url?: string | null;
}) {
  const errors: FieldErrors<"name" | "website_url"> = {};
  const name = normalizeText(payload.name);
  const websiteResult = tryNormalizeUrl(payload.website_url);

  if (!name) {
    errors.name = "Competitor name is required.";
  }

  if (websiteResult.error) {
    errors.website_url = websiteResult.error;
  }

  if (Object.keys(errors).length) {
    return { data: null, errors };
  }

  return {
    data: {
      name,
      website_url: websiteResult.value,
      aliases: [] as string[],
    },
    errors: null,
  };
}

export function normalizeCompetitorKey(competitor: {
  name?: string | null;
  website_url?: string | null;
}) {
  const normalizedName = normalizeText(competitor.name).toLowerCase();
  const normalizedUrl = normalizeText(competitor.website_url).toLowerCase();

  return `${normalizedName}::${normalizedUrl}`;
}
