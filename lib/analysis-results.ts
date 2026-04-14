import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";

export type TopCitedSource = {
  url: string;
  citation_count: number;
};

export type ProjectSnapshotProject = Pick<
  ProjectRecord,
  | "id"
  | "target_type"
  | "name"
  | "website_url"
  | "category"
  | "market"
  | "country"
  | "description"
  | "aliases"
  | "created_at"
  | "updated_at"
>;

export type ProjectSnapshotCompetitor = Pick<
  CompetitorRecord,
  "id" | "name" | "website_url" | "aliases" | "created_at" | "updated_at"
>;

export type ProjectSnapshot = {
  project: ProjectSnapshotProject;
  competitors: ProjectSnapshotCompetitor[];
};

export type AnalysisRunSummary = {
  mode: string;
  rule_version: string;
  prompt_count: number;
  completed_count: number;
  failed_count: number;
  mention_rate: number;
  average_rank: number | null;
  citation_rate: number;
  competitor_share: number;
  visibility_score: number;
  top_cited_sources: TopCitedSource[];
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\s+/g, " ").trim();
}

function normalizeAliases(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(value.map((item) => normalizeText(item)).filter(Boolean)),
  );
}

function normalizeOptionalNumber(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return value;
}

function normalizeNumber(value: unknown, defaultValue = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return defaultValue;
  }

  return value;
}

function normalizeProjectSnapshotProject(
  value: Record<string, unknown>,
): ProjectSnapshotProject {
  return {
    id: normalizeText(value.id),
    target_type: normalizeText(value.target_type) as ProjectRecord["target_type"],
    name: normalizeText(value.name),
    website_url: normalizeText(value.website_url) || null,
    category: normalizeText(value.category) || null,
    market: normalizeText(value.market) || null,
    country: normalizeText(value.country) || null,
    description: normalizeText(value.description) || null,
    aliases: normalizeAliases(value.aliases),
    created_at: normalizeText(value.created_at) || undefined,
    updated_at: normalizeText(value.updated_at) || undefined,
  };
}

function normalizeProjectSnapshotCompetitor(
  value: unknown,
): ProjectSnapshotCompetitor | null {
  if (!isObject(value)) {
    return null;
  }

  const name = normalizeText(value.name);

  if (!name) {
    return null;
  }

  return {
    id: normalizeText(value.id),
    name,
    website_url: normalizeText(value.website_url) || null,
    aliases: normalizeAliases(value.aliases),
    created_at: normalizeText(value.created_at) || "",
    updated_at: normalizeText(value.updated_at) || undefined,
  };
}

function normalizeTopCitedSource(value: unknown): TopCitedSource | null {
  if (!isObject(value)) {
    return null;
  }

  const url = normalizeText(value.url);
  const citationCount = normalizeNumber(value.citation_count);

  if (!url || citationCount < 1) {
    return null;
  }

  return {
    url,
    citation_count: citationCount,
  };
}

export function buildProjectSnapshot(
  project: ProjectRecord,
  competitors: CompetitorRecord[],
): ProjectSnapshot {
  return {
    project: {
      id: project.id,
      target_type: project.target_type,
      name: project.name,
      website_url: project.website_url,
      category: project.category,
      market: project.market,
      country: project.country,
      description: project.description,
      aliases: [...project.aliases],
      created_at: project.created_at,
      updated_at: project.updated_at,
    },
    competitors: competitors.map((competitor) => ({
      id: competitor.id,
      name: competitor.name,
      website_url: competitor.website_url,
      aliases: [...competitor.aliases],
      created_at: competitor.created_at,
      updated_at: competitor.updated_at,
    })),
  };
}

export function buildTopCitedSources(
  sourceUrlsByItem: Array<readonly string[]>,
  limit = 5,
) {
  const citationCountByUrl = new Map<string, number>();

  for (const sourceUrls of sourceUrlsByItem) {
    for (const url of sourceUrls) {
      citationCountByUrl.set(url, (citationCountByUrl.get(url) ?? 0) + 1);
    }
  }

  return Array.from(citationCountByUrl.entries())
    .map(([url, citation_count]) => ({
      url,
      citation_count,
    }))
    .sort(
      (left, right) =>
        right.citation_count - left.citation_count ||
        left.url.localeCompare(right.url),
    )
    .slice(0, limit);
}

export function normalizeProjectSnapshot(value: unknown): ProjectSnapshot | null {
  if (!isObject(value)) {
    return null;
  }

  const rawProject = isObject(value.project) ? value.project : value;
  const rawCompetitors = Array.isArray(value.competitors) ? value.competitors : [];
  const project = normalizeProjectSnapshotProject(rawProject);

  if (!project.name) {
    return null;
  }

  return {
    project,
    competitors: rawCompetitors.flatMap((competitor) => {
      const normalized = normalizeProjectSnapshotCompetitor(competitor);
      return normalized ? [normalized] : [];
    }),
  };
}

export function normalizeRunSummary(value: unknown): AnalysisRunSummary {
  const summary = isObject(value) ? value : {};
  const topCitedSources = Array.isArray(summary.top_cited_sources)
    ? summary.top_cited_sources.flatMap((source) => {
        const normalized = normalizeTopCitedSource(source);
        return normalized ? [normalized] : [];
      })
    : [];

  return {
    mode: normalizeText(summary.mode) || "web_assisted",
    rule_version: normalizeText(summary.rule_version),
    prompt_count: normalizeNumber(summary.prompt_count),
    completed_count: normalizeNumber(summary.completed_count),
    failed_count: normalizeNumber(summary.failed_count),
    mention_rate: normalizeNumber(summary.mention_rate),
    average_rank: normalizeOptionalNumber(summary.average_rank),
    citation_rate: normalizeNumber(summary.citation_rate),
    competitor_share: normalizeNumber(summary.competitor_share),
    visibility_score: normalizeNumber(summary.visibility_score),
    top_cited_sources: topCitedSources,
  };
}

export function getSourceLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function formatRunStatus(status: string) {
  return status
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
