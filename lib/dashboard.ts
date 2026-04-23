import {
  buildClientReport,
  normalizeProjectReportMetricSnapshot,
  normalizeRunSummary,
  type ClientReport,
} from "@/lib/analysis-results";

type SupabaseServerClient = Awaited<
  ReturnType<(typeof import("@/lib/supabase/server"))["createClient"]>
>;

type ProjectRow = {
  id: string;
  name: string;
  target_type: string;
};

type FeaturedRunRow = {
  id: string;
  project_id: string;
  summary_json: unknown;
  kpi_schema_version: string;
  completed_at: string | null;
  created_at: string;
};

type CoreItemVersionRow = {
  prompt_set_version: string;
  evaluator_version: string;
};

export type DashboardProjectSummary = {
  id: string;
  name: string;
  targetType: string;
  aiVisibilityScore: number | null;
  latestRunAt: string | null;
};

export type DashboardViewData = {
  errorMessage: string | null;
  projects: DashboardProjectSummary[];
  featuredProject: DashboardProjectSummary | null;
  featuredRunId: string | null;
  featuredRunAt: string | null;
  report: ClientReport | null;
};

const PROJECT_METRICS_V3_SELECT = [
  "project_id",
  "latest_run_id",
  "latest_run_at",
  "metrics_source",
  "visibility_score_scope",
  "ai_visibility_score",
  "visibility_score",
  "mention_rate",
  "average_rank",
  "citation_rate",
  "competitor_share",
  "search_intent_breakdown",
  "competitor_comparison",
  "recommendation_quality",
  "citation_evidence_strength",
  "growth_opportunities",
].join(", ");

const LEGACY_PROJECT_METRICS_SELECT = [
  "project_id",
  "latest_run_at",
  "mention_rate",
  "average_rank",
  "citation_rate",
  "competitor_share",
  "visibility_score",
].join(", ");

async function loadProjectMetricRows(supabase: SupabaseServerClient) {
  const v3Result = await supabase
    .from("project_metrics_v3")
    .select(PROJECT_METRICS_V3_SELECT);

  if (!v3Result.error) {
    return (v3Result.data ?? []).flatMap((row) => {
      const normalized = normalizeProjectReportMetricSnapshot(row);
      return normalized ? [normalized] : [];
    });
  }

  const legacyResult = await supabase
    .from("project_metrics")
    .select(LEGACY_PROJECT_METRICS_SELECT);

  if (legacyResult.error) {
    return [];
  }

  return (legacyResult.data ?? []).flatMap((row) => {
    const normalized = normalizeProjectReportMetricSnapshot(row);
    return normalized ? [normalized] : [];
  });
}

async function loadCoreItemVersion(
  supabase: SupabaseServerClient,
  runId: string,
) {
  const versionResult = await supabase
    .from("analysis_items")
    .select("prompt_set_version, evaluator_version")
    .eq("run_id", runId)
    .eq("prompt_set_key", "core")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (versionResult.error || !versionResult.data) {
    return null;
  }

  return versionResult.data as CoreItemVersionRow;
}

export async function loadDashboardViewData(
  supabase: SupabaseServerClient,
): Promise<DashboardViewData> {
  const [projectsResult, projectMetricRows, featuredRunResult] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, target_type")
      .order("name", { ascending: true }),
    loadProjectMetricRows(supabase),
    supabase
      .from("analysis_runs")
      .select("id, project_id, summary_json, kpi_schema_version, completed_at, created_at")
      .in("status", ["completed", "completed_with_errors"])
      .order("completed_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  if (projectsResult.error) {
    return {
      errorMessage: "We could not load the dashboard right now.",
      projects: [],
      featuredProject: null,
      featuredRunId: null,
      featuredRunAt: null,
      report: null,
    };
  }

  const projects = (projectsResult.data ?? []) as ProjectRow[];
  const metricByProjectId = new Map(
    projectMetricRows.map((metric) => [metric.project_id, metric] as const),
  );
  const projectSummaries = projects
    .map<DashboardProjectSummary>((project) => {
      const metric = metricByProjectId.get(project.id) ?? null;

      return {
        id: project.id,
        name: project.name,
        targetType: project.target_type,
        aiVisibilityScore:
          metric?.ai_visibility_score ?? metric?.visibility_score ?? null,
        latestRunAt: metric?.latest_run_at ?? null,
      };
    })
    .sort((left, right) => {
      const leftTimestamp = left.latestRunAt
        ? new Date(left.latestRunAt).getTime()
        : 0;
      const rightTimestamp = right.latestRunAt
        ? new Date(right.latestRunAt).getTime()
        : 0;

      return (
        rightTimestamp - leftTimestamp || left.name.localeCompare(right.name)
      );
    });

  const featuredRun = ((featuredRunResult.data ?? [])[0] ?? null) as
    | FeaturedRunRow
    | null;
  const featuredProjectFromRun = featuredRun
    ? projectSummaries.find((project) => project.id === featuredRun.project_id) ??
      null
    : null;

  if (featuredRun && featuredProjectFromRun) {
    const coreItemVersion = await loadCoreItemVersion(supabase, featuredRun.id);

    return {
      errorMessage: null,
      projects: projectSummaries,
      featuredProject: featuredProjectFromRun,
      featuredRunId: featuredRun.id,
      featuredRunAt: featuredRun.completed_at ?? featuredRun.created_at,
      report: buildClientReport({
        summary: normalizeRunSummary(featuredRun.summary_json),
        projectMetric: metricByProjectId.get(featuredProjectFromRun.id) ?? null,
        methodology: {
          corePromptSetVersion: coreItemVersion?.prompt_set_version ?? null,
          evaluatorVersion: coreItemVersion?.evaluator_version ?? null,
          kpiSchemaVersion: featuredRun.kpi_schema_version,
        },
      }),
    };
  }

  const fallbackProject = projectSummaries.find((project) => project.latestRunAt) ?? null;
  const fallbackMetric = fallbackProject
    ? metricByProjectId.get(fallbackProject.id) ?? null
    : null;

  return {
    errorMessage: null,
    projects: projectSummaries,
    featuredProject: fallbackProject,
    featuredRunId: fallbackMetric?.latest_run_id || null,
    featuredRunAt: fallbackMetric?.latest_run_at || null,
    report: fallbackMetric
      ? buildClientReport({
          projectMetric: fallbackMetric,
        })
      : null,
  };
}

export async function loadProjectMetricSnapshot(
  supabase: SupabaseServerClient,
  projectId: string,
) {
  const v3Result = await supabase
    .from("project_metrics_v3")
    .select(PROJECT_METRICS_V3_SELECT)
    .eq("project_id", projectId)
    .maybeSingle();

  if (!v3Result.error && v3Result.data) {
    return normalizeProjectReportMetricSnapshot(v3Result.data);
  }

  const legacyResult = await supabase
    .from("project_metrics")
    .select(LEGACY_PROJECT_METRICS_SELECT)
    .eq("project_id", projectId)
    .maybeSingle();

  if (legacyResult.error || !legacyResult.data) {
    return null;
  }

  return normalizeProjectReportMetricSnapshot(legacyResult.data);
}

export async function loadRunMethodologyDetails(
  supabase: SupabaseServerClient,
  runId: string,
) {
  return loadCoreItemVersion(supabase, runId);
}
