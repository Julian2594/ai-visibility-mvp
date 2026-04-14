import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatRunStatus, normalizeRunSummary } from "@/lib/analysis-results";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { Clock3, FolderKanban, TrendingUp } from "lucide-react";
import Link from "next/link";

type ProjectRow = {
  id: string;
  name: string;
  target_type: string;
};

type RunRow = {
  id: string;
  project_id: string;
  status: string;
  rule_version: string;
  created_at: string;
  completed_at: string | null;
  summary_json: unknown;
};

type ProjectMetricRow = {
  project_id: string;
  latest_run_at: string | null;
  mention_rate: number | null;
  average_rank: number | null;
  citation_rate: number | null;
  competitor_share: number | null;
  visibility_score: number | null;
};

const shortDateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
});

function statusClasses(status: string) {
  switch (status) {
    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "completed_with_errors":
      return "border-amber-200 bg-amber-50 text-amber-900";
    case "failed":
      return "border-red-200 bg-red-50 text-red-900";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

function visibilityClasses(score: number) {
  if (score >= 70) {
    return "bg-emerald-50 text-emerald-900 ring-emerald-200";
  }

  if (score >= 40) {
    return "bg-amber-50 text-amber-900 ring-amber-200";
  }

  return "bg-slate-100 text-slate-700 ring-slate-200";
}

function formatShortDate(value: string | null | undefined) {
  if (!value) {
    return "No date";
  }

  return shortDateFormatter.format(new Date(value));
}

function getRunDisplayDate(run: Pick<RunRow, "completed_at" | "created_at">) {
  return run.completed_at ?? run.created_at;
}

function isFinalizedRun(status: string) {
  return status === "completed" || status === "completed_with_errors";
}

function DashboardStatCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: typeof FolderKanban;
}) {
  return (
    <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="space-y-2">
          <CardDescription>{title}</CardDescription>
          <CardTitle className="text-3xl tracking-tight text-slate-950">
            {value}
          </CardTitle>
        </div>
        <div className="rounded-full bg-slate-100 p-2 text-slate-700">
          <Icon className="size-4" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-6 text-slate-600">{description}</p>
      </CardContent>
    </Card>
  );
}

function SectionMessage({
  title,
  description,
  tone = "muted",
}: {
  title: string;
  description: string;
  tone?: "muted" | "error";
}) {
  const classes =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-900"
      : "border-dashed border-slate-300 bg-slate-50/70 text-slate-600";

  return (
    <div className={`rounded-xl border p-5 text-sm leading-6 ${classes}`}>
      <p className="font-medium">{title}</p>
      <p className="mt-1">{description}</p>
    </div>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();

  const [projectsResult, metricsResult, recentRunsResult, trendRunsResult] =
    await Promise.all([
      supabase
        .from("projects")
        .select("id, name, target_type")
        .order("name", { ascending: true }),
      supabase
        .from("project_metrics")
        .select(
          "project_id, latest_run_at, mention_rate, average_rank, citation_rate, competitor_share, visibility_score",
        ),
      supabase
        .from("analysis_runs")
        .select(
          "id, project_id, status, rule_version, created_at, completed_at, summary_json",
        )
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("analysis_runs")
        .select(
          "id, project_id, status, rule_version, created_at, completed_at, summary_json",
        )
        .in("status", ["completed", "completed_with_errors"])
        .order("completed_at", { ascending: false })
        .limit(6),
    ]);

  if (projectsResult.error || metricsResult.error) {
    return (
      <Card className="border-red-200 bg-red-50/90">
        <CardHeader>
          <CardTitle className="text-red-950">
            We could not load the dashboard.
          </CardTitle>
          <CardDescription className="text-red-900">
            The project list or `project_metrics` view is unavailable for this
            signed-in user.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-6 text-red-900">
          <p>
            Confirm the `projects` table, `project_metrics` view, and related
            RLS policies are set up correctly, then refresh the page.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/projects"
              className="inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2 font-medium text-red-900 transition-colors hover:bg-red-100"
            >
              Open projects
            </Link>
            <Link
              href="/runs"
              className="inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2 font-medium text-red-900 transition-colors hover:bg-red-100"
            >
              Open runs
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const projects = (projectsResult.data ?? []) as ProjectRow[];
  const metricRows = (metricsResult.data ?? []) as ProjectMetricRow[];
  const recentRuns = (recentRunsResult.data ?? []) as RunRow[];
  const trendRuns = (trendRunsResult.data ?? []) as RunRow[];
  const metricByProjectId = new Map(
    metricRows.map((metric) => [metric.project_id, metric]),
  );
  const projectNamesById = Object.fromEntries(
    projects.map((project) => [project.id, project.name]),
  );

  const projectSnapshots = projects
    .map((project) => ({
      project,
      metric: metricByProjectId.get(project.id) ?? null,
    }))
    .sort((left, right) => {
      const leftTimestamp = left.metric?.latest_run_at
        ? new Date(left.metric.latest_run_at).getTime()
        : 0;
      const rightTimestamp = right.metric?.latest_run_at
        ? new Date(right.metric.latest_run_at).getTime()
        : 0;

      if (leftTimestamp !== rightTimestamp) {
        return rightTimestamp - leftTimestamp;
      }

      return left.project.name.localeCompare(right.project.name);
    });

  const finalizedTrendRuns = trendRuns
    .map((run) => ({
      ...run,
      summary: normalizeRunSummary(run.summary_json),
      projectName: projectNamesById[run.project_id] ?? "Project",
    }))
    .reverse();

  const latestRunDate = recentRuns[0] ? getRunDisplayDate(recentRuns[0]) : null;
  const projectsWithMetrics = projectSnapshots.filter(
    (snapshot) => snapshot.metric?.latest_run_at,
  ).length;
  const averageTrendScore = finalizedTrendRuns.length
    ? Math.round(
        finalizedTrendRuns.reduce(
          (total, run) => total + run.summary.visibility_score,
          0,
        ) / finalizedTrendRuns.length,
      )
    : null;

  if (!projects.length) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 text-emerald-900"
          >
            Dashboard
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
            Visibility at a glance
          </h1>
          <p className="max-w-3xl text-base leading-7 text-slate-600">
            The dashboard fills in once a signed-in user creates projects and
            starts running analysis.
          </p>
        </div>

        <Card className="border-dashed border-slate-300 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>No tracked projects yet</CardTitle>
            <CardDescription>
              Create a project first, then the dashboard will show project
              metrics, recent runs, and score trends without exposing prompt
              text.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link
              href="/projects"
              className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
            >
              Create a project
            </Link>
            <Link
              href="/runs"
              className="inline-flex items-center justify-center rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
            >
              View runs
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-emerald-200 bg-emerald-50 text-emerald-900"
        >
          Dashboard
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
          Visibility at a glance
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Review the latest project-level metrics from `project_metrics`, scan
          recent runs, and spot visibility movement over time in one light
          dashboard.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <DashboardStatCard
          title="Tracked projects"
          value={String(projects.length)}
          description="Projects currently owned by the signed-in user."
          icon={FolderKanban}
        />
        <DashboardStatCard
          title="Latest run date"
          value={
            recentRunsResult.error
              ? "Unavailable"
              : latestRunDate
                ? formatDateTime(latestRunDate)
                : "No runs yet"
          }
          description={
            recentRunsResult.error
              ? "Recent run activity could not be loaded for this user."
              : "Based on the newest analysis run stored in this workspace."
          }
          icon={Clock3}
        />
        <DashboardStatCard
          title="Projects with metrics"
          value={String(projectsWithMetrics)}
          description={
            averageTrendScore == null
              ? "Projects that already have a completed visibility snapshot."
              : `Average recent visibility score: ${averageTrendScore}.`
          }
          icon={TrendingUp}
        />
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Project visibility</CardTitle>
          <CardDescription>
            One row per project with the latest metrics returned by
            `project_metrics`.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="min-w-[920px] divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  <th className="pb-3 pr-4">Project</th>
                  <th className="pb-3 pr-4">Latest run</th>
                  <th className="pb-3 pr-4">Visibility</th>
                  <th className="pb-3 pr-4">Mention rate</th>
                  <th className="pb-3 pr-4">Average rank</th>
                  <th className="pb-3 pr-4">Citation rate</th>
                  <th className="pb-3">Competitor share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {projectSnapshots.map(({ project, metric }) => {
                  const hasMetrics = Boolean(metric?.latest_run_at);

                  return (
                    <tr key={project.id}>
                      <td className="py-4 pr-4 align-top">
                        <div className="space-y-1">
                          <Link
                            href={`/projects/${project.id}`}
                            className="font-medium text-slate-950 transition-colors hover:text-slate-700"
                          >
                            {project.name}
                          </Link>
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                            {project.target_type}
                          </p>
                        </div>
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-600">
                        {hasMetrics
                          ? formatDateTime(metric?.latest_run_at)
                          : "No completed run yet"}
                      </td>
                      <td className="py-4 pr-4 align-top">
                        {hasMetrics ? (
                          <span
                            className={`inline-flex rounded-full px-3 py-1 font-medium ring-1 ring-inset ${visibilityClasses(
                              metric?.visibility_score ?? 0,
                            )}`}
                          >
                            {metric?.visibility_score ?? 0}
                          </span>
                        ) : (
                          <span className="text-slate-400">--</span>
                        )}
                      </td>
                      <td className="py-4 pr-4 align-top font-medium text-slate-950">
                        {hasMetrics ? (
                          formatPercent(metric?.mention_rate)
                        ) : (
                          <span className="font-normal text-slate-400">--</span>
                        )}
                      </td>
                      <td className="py-4 pr-4 align-top font-medium text-slate-950">
                        {hasMetrics && metric?.average_rank != null ? (
                          formatNumber(metric.average_rank)
                        ) : (
                          <span className="font-normal text-slate-400">--</span>
                        )}
                      </td>
                      <td className="py-4 pr-4 align-top font-medium text-slate-950">
                        {hasMetrics ? (
                          formatPercent(metric?.citation_rate)
                        ) : (
                          <span className="font-normal text-slate-400">--</span>
                        )}
                      </td>
                      <td className="py-4 align-top font-medium text-slate-950">
                        {hasMetrics ? (
                          formatNumber(metric?.competitor_share)
                        ) : (
                          <span className="font-normal text-slate-400">--</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Recent runs</CardTitle>
            <CardDescription>
              The newest run activity across all tracked projects.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentRunsResult.error ? (
              <SectionMessage
                tone="error"
                title="Recent runs are unavailable"
                description="The dashboard could not read `analysis_runs` for this user."
              />
            ) : recentRuns.length ? (
              recentRuns.map((run) => {
                const summary = normalizeRunSummary(run.summary_json);

                return (
                  <Link
                    key={run.id}
                    href={`/runs/${run.id}`}
                    className="block rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 transition-colors hover:border-slate-300 hover:bg-slate-50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-950">
                          {projectNamesById[run.project_id] ?? "Project"}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          Started {formatDateTime(run.created_at)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                          run.status,
                        )}`}
                      >
                        {formatRunStatus(run.status)}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                      <span>Rule version: {run.rule_version}</span>
                      <span>
                        {run.completed_at
                          ? `Completed ${formatDateTime(run.completed_at)}`
                          : "Still running"}
                      </span>
                      {isFinalizedRun(run.status) ? (
                        <span className="rounded-full bg-slate-950 px-3 py-1 font-medium text-white">
                          Visibility {summary.visibility_score}
                        </span>
                      ) : null}
                    </div>
                  </Link>
                );
              })
            ) : (
              <SectionMessage
                title="No runs yet"
                description="Run history will appear here after the first analysis is created."
              />
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Visibility trend</CardTitle>
            <CardDescription>
              Recent visibility scores from finalized run summaries.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {trendRunsResult.error ? (
              <SectionMessage
                tone="error"
                title="Trend data is unavailable"
                description="The dashboard could not read recent finalized runs."
              />
            ) : finalizedTrendRuns.length ? (
              <div className="space-y-5">
                <div className="flex h-56 items-end gap-3">
                  {finalizedTrendRuns.map((run) => {
                    const barHeight = run.summary.visibility_score
                      ? `${run.summary.visibility_score}%`
                      : "4px";

                    return (
                      <div
                        key={run.id}
                        className="flex min-w-0 flex-1 flex-col justify-end gap-3"
                      >
                        <p className="text-center text-sm font-semibold text-slate-950">
                          {run.summary.visibility_score}
                        </p>
                        <Link
                          href={`/runs/${run.id}`}
                          className="flex h-36 items-end rounded-2xl border border-slate-200/80 bg-slate-50/80 p-2 transition-colors hover:border-slate-300 hover:bg-slate-50"
                        >
                          <span
                            className="block w-full rounded-xl bg-[linear-gradient(180deg,#34d399_0%,#0f766e_100%)]"
                            style={{ height: barHeight }}
                          />
                        </Link>
                        <div className="space-y-1 text-center">
                          <p className="truncate text-xs font-medium text-slate-700">
                            {run.projectName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatShortDate(getRunDisplayDate(run))}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-600">
                  Average visibility across these runs: {" "}
                  <span className="font-semibold text-slate-950">
                    {averageTrendScore ?? 0}
                  </span>
                </div>
              </div>
            ) : (
              <SectionMessage
                title="No trend data yet"
                description="Visibility scores will chart here after completed runs start storing summaries."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
