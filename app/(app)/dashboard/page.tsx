import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { BarChart3, FolderKanban, PlayCircle, Users } from "lucide-react";

type ProjectRow = {
  id: string;
  name: string;
  target_type: string;
  website_url: string | null;
  updated_at: string;
};

type RunRow = {
  id: string;
  project_id: string;
  status: string;
  created_at: string;
  completed_at: string | null;
  rule_version: string;
};

type MetricRow = {
  project_id: string;
  latest_run_at: string | null;
  mention_rate: number | null;
  average_rank: number | null;
  citation_rate: number | null;
  competitor_share: number | null;
  visibility_score: number | null;
};

function StatCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-2">
          <CardDescription>{title}</CardDescription>
          <CardTitle className="text-3xl">{value}</CardTitle>
        </div>
        <div className="rounded-full bg-slate-100 p-2 text-slate-700">
          <Icon className="size-4" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();

  const [
    projectCountResult,
    competitorCountResult,
    runCountResult,
    recentProjectsResult,
    recentRunsResult,
    metricsResult,
  ] = await Promise.all([
    supabase.from("projects").select("*", { count: "exact", head: true }),
    supabase.from("competitors").select("*", { count: "exact", head: true }),
    supabase.from("analysis_runs").select("*", { count: "exact", head: true }),
    supabase
      .from("projects")
      .select("id, name, target_type, website_url, updated_at")
      .order("updated_at", { ascending: false })
      .limit(4),
    supabase
      .from("analysis_runs")
      .select("id, project_id, status, created_at, completed_at, rule_version")
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("project_metrics")
      .select(
        "project_id, latest_run_at, mention_rate, average_rank, citation_rate, competitor_share, visibility_score",
      )
      .order("visibility_score", { ascending: false })
      .limit(3),
  ]);

  const errors = [
    projectCountResult.error,
    competitorCountResult.error,
    runCountResult.error,
    recentProjectsResult.error,
    recentRunsResult.error,
    metricsResult.error,
  ].filter(Boolean);

  const recentProjects = (recentProjectsResult.data ?? []) as ProjectRow[];
  const recentRuns = (recentRunsResult.data ?? []) as RunRow[];
  const metricRows = (metricsResult.data ?? []) as MetricRow[];

  const projectNamesById: Record<string, string> = Object.fromEntries(
    recentProjects.map((project) => [project.id, project.name]),
  );

  const missingProjectIds = Array.from(
    new Set(
      [...recentRuns.map((run) => run.project_id), ...metricRows.map((row) => row.project_id)].filter(
        (projectId) => !projectNamesById[projectId],
      ),
    ),
  );

  if (missingProjectIds.length) {
    const { data: missingProjects } = await supabase
      .from("projects")
      .select("id, name")
      .in("id", missingProjectIds);

    for (const project of missingProjects ?? []) {
      projectNamesById[project.id] = project.name;
    }
  }

  const topVisibilityScore = metricRows[0]?.visibility_score;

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
          Recommendation visibility at a glance
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          This workspace summarizes projects, competitors, analysis runs, and
          score snapshots without exposing prompt text in the normal UI.
        </p>
      </div>

      {errors.length ? (
        <Card className="border-red-200 bg-red-50/90">
          <CardHeader>
            <CardTitle className="text-red-950">
              We could not load the dashboard data.
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-red-900">
            Check the Supabase tables and RLS policies, then refresh the page.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Projects tracked"
              value={String(projectCountResult.count ?? 0)}
              description="Tracked websites, services, products, and brands."
              icon={FolderKanban}
            />
            <StatCard
              title="Competitors saved"
              value={String(competitorCountResult.count ?? 0)}
              description="Competitors captured across all owned projects."
              icon={Users}
            />
            <StatCard
              title="Analysis runs"
              value={String(runCountResult.count ?? 0)}
              description="All runs stored in this workspace so far."
              icon={PlayCircle}
            />
            <StatCard
              title="Best visibility score"
              value={topVisibilityScore != null ? String(topVisibilityScore) : "No data"}
              description="Based on the latest completed run for each project."
              icon={BarChart3}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
              <CardHeader>
                <CardTitle>Recent projects</CardTitle>
                <CardDescription>
                  Your latest tracked targets and the last update time.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {recentProjects.length ? (
                  recentProjects.map((project) => (
                    <div
                      key={project.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-medium text-slate-950">
                            {project.name}
                          </p>
                          <p className="text-sm capitalize text-slate-500">
                            {project.target_type}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(project.updated_at)}
                        </p>
                      </div>
                      <p className="mt-3 text-sm text-slate-600">
                        {project.website_url ?? "Website not added yet."}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
                    No projects yet. Once a user creates their first project, it
                    will appear here.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
              <CardHeader>
                <CardTitle>Recent runs</CardTitle>
                <CardDescription>
                  Recent run status without displaying any stored prompt text.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {recentRuns.length ? (
                  recentRuns.map((run) => (
                    <div
                      key={run.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-medium text-slate-950">
                            {projectNamesById[run.project_id] ?? "Project"}
                          </p>
                          <p className="text-sm capitalize text-slate-500">
                            {run.status}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(run.created_at)}
                        </p>
                      </div>
                      <p className="mt-3 text-sm text-slate-600">
                        Rule version: {run.rule_version}
                        {run.completed_at
                          ? ` • Completed ${formatDateTime(run.completed_at)}`
                          : " • Still in progress"}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
                    No analysis runs yet. Run history will appear here after the
                    first project analysis completes.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
            <CardHeader>
              <CardTitle>Visibility snapshot</CardTitle>
              <CardDescription>
                Latest completed-run metrics from the `project_metrics` view.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {metricRows.length ? (
                metricRows.map((metric) => (
                  <div
                    key={metric.project_id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-950">
                          {projectNamesById[metric.project_id] ?? "Project"}
                        </p>
                        <p className="text-sm text-slate-500">
                          Latest run: {formatDateTime(metric.latest_run_at)}
                        </p>
                      </div>
                      <div className="rounded-full bg-slate-950 px-3 py-1 text-sm font-medium text-white">
                        Visibility {metric.visibility_score ?? 0}
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                          Mention rate
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-950">
                          {formatPercent(metric.mention_rate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                          Average rank
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-950">
                          {formatNumber(metric.average_rank)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                          Citation rate
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-950">
                          {formatPercent(metric.citation_rate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                          Competitor share
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-950">
                          {formatNumber(metric.competitor_share)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
                  No completed runs yet. Visibility metrics will appear after
                  the first finished analysis.
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
