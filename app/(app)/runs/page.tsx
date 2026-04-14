import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatRunStatus,
  getSourceLabel,
  normalizeRunSummary,
} from "@/lib/analysis-results";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

type RunRow = {
  id: string;
  project_id: string;
  status: string;
  mode: string;
  rule_version: string;
  summary_json: unknown;
  created_at: string;
  completed_at: string | null;
  error_message: string | null;
};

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

export default async function RunsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("analysis_runs")
    .select(
      "id, project_id, status, mode, rule_version, summary_json, created_at, completed_at, error_message",
    )
    .order("created_at", { ascending: false });

  const runs = (data ?? []) as RunRow[];
  const projectIds = Array.from(new Set(runs.map((run) => run.project_id)));

  const projectNamesById: Record<string, string> = {};

  if (projectIds.length) {
    const { data: projects } = await supabase
      .from("projects")
      .select("id, name")
      .in("id", projectIds);

    for (const project of projects ?? []) {
      projectNamesById[project.id] = project.name;
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-emerald-200 bg-emerald-50 text-emerald-900"
        >
          Runs
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
          Review stored run results
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Run history shows metrics, status, and cited sources for each stored
          analysis without exposing the hidden prompt text in the normal UI.
        </p>
      </div>

      {error ? (
        <Card className="border-red-200 bg-red-50/90">
          <CardHeader>
            <CardTitle className="text-red-950">
              We could not load run history.
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-red-900">
            Confirm the `analysis_runs` table and related policies are working
            for the authenticated user.
          </CardContent>
        </Card>
      ) : runs.length ? (
        <div className="grid gap-4">
          {runs.map((run) => {
            const summary = normalizeRunSummary(run.summary_json);

            return (
              <Card
                key={run.id}
                className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50"
              >
              <CardHeader className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                          run.status,
                        )}`}
                      >
                        {formatRunStatus(run.status)}
                      </span>
                      <span className="text-xs uppercase tracking-[0.2em] text-slate-500">
                        {run.mode}
                      </span>
                    </div>
                    <CardTitle className="text-xl text-slate-950">
                      {projectNamesById[run.project_id] ?? "Project"}
                    </CardTitle>
                    <CardDescription className="sr-only">
                      {run.status} • {run.mode}
                    </CardDescription>
                    <p className="mt-1 text-sm text-slate-500">
                      Started {formatDateTime(run.created_at)}
                    </p>
                  </div>
                  <Link
                    href={`/runs/${run.id}`}
                    className="inline-flex items-center justify-center rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
                  >
                    Open run
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 text-sm leading-6 text-slate-600">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Visibility score
                    </p>
                    <p className="mt-1 text-lg font-semibold text-slate-950">
                      {summary.visibility_score}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Mention rate
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {formatPercent(summary.mention_rate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Average rank
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {formatNumber(summary.average_rank)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Citation rate
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {formatPercent(summary.citation_rate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Competitor share
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {formatNumber(summary.competitor_share)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Completed
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {formatDateTime(run.completed_at)}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Top cited sources
                    </p>
                    {summary.top_cited_sources.length ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {summary.top_cited_sources.slice(0, 3).map((source) => (
                          <a
                            key={source.url}
                            href={source.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-950"
                          >
                            <span>{getSourceLabel(source.url)}</span>
                            <span>{source.citation_count}x</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">
                        No cited sources were stored for this run.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Run details
                    </p>
                    <p className="mt-2 text-slate-700">
                      Rule version: {run.rule_version}
                    </p>
                    <p className="text-slate-700">
                      Items: {summary.completed_count}/{summary.prompt_count}{" "}
                      completed
                    </p>
                    <p className="break-all text-slate-700">Run ID: {run.id}</p>
                  </div>
                </div>
                {run.error_message ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
                    {run.error_message}
                  </div>
                ) : null}
              </CardContent>
            </Card>
            );
          })}
        </div>
      ) : (
        <Card className="border-dashed border-slate-300 bg-white/90">
          <CardHeader>
            <CardTitle>No runs yet</CardTitle>
            <CardDescription>
              Analysis jobs will appear here after the first project run is
              created.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
