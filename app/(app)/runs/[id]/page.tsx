import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  buildTopCitedSources,
  formatRunStatus,
  getSourceLabel,
  normalizeProjectSnapshot,
  normalizeRunSummary,
} from "@/lib/analysis-results";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";

type PageProps = {
  params: Promise<{ id: string }>;
};

type RunRow = {
  id: string;
  project_id: string;
  status: string;
  mode: string;
  rule_version: string;
  project_snapshot: unknown;
  summary_json: unknown;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
};

type AnalysisItemRow = {
  id: string;
  prompt_key: string;
  prompt_bucket: string;
  prompt_text: string;
  status: string;
  raw_output: string | null;
  parsed_output: unknown;
  source_urls: unknown;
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

function normalizeSourceUrls(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

export default async function RunDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const [runResult, itemsResult] = await Promise.all([
    supabase
      .from("analysis_runs")
      .select(
        "id, project_id, status, mode, rule_version, project_snapshot, summary_json, error_message, started_at, completed_at",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("analysis_items")
      .select(
        "id, prompt_key, prompt_bucket, prompt_text, status, raw_output, parsed_output, source_urls",
      )
      .eq("run_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (runResult.error) {
    return (
      <Card className="border-red-200 bg-red-50/90">
        <CardHeader>
          <CardTitle className="text-red-950">
            We could not load this run.
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-red-900">
          Confirm the `analysis_runs` table and related policies are working
          for the authenticated user.
        </CardContent>
      </Card>
    );
  }

  if (!runResult.data) {
    notFound();
  }

  const run = runResult.data as RunRow;
  const items = (itemsResult.data ?? []) as AnalysisItemRow[];
  const summary = normalizeRunSummary(run.summary_json);
  const snapshot = normalizeProjectSnapshot(run.project_snapshot);
  const topCitedSources = summary.top_cited_sources.length
    ? summary.top_cited_sources
    : buildTopCitedSources(items.map((item) => normalizeSourceUrls(item.source_urls)));
  const projectName = snapshot?.project.name ?? "Project";
  const competitorCount = snapshot?.competitors.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 text-emerald-900"
          >
            Run detail
          </Badge>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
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
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
              {projectName}
            </h1>
            <p className="max-w-3xl text-base leading-7 text-slate-600">
              Stored summary metrics for this analysis run. Hidden prompt text
              stays out of the main UI and only appears in the debug section
              below when needed.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/runs"
            className="inline-flex items-center justify-center rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
          >
            Back to runs
          </Link>
          <Link
            href={`/projects/${run.project_id}`}
            className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            Open project
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Visibility score</CardDescription>
            <CardTitle className="text-3xl">{summary.visibility_score}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Mention rate</CardDescription>
            <CardTitle className="text-3xl">
              {formatPercent(summary.mention_rate)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Average rank</CardDescription>
            <CardTitle className="text-3xl">
              {formatNumber(summary.average_rank)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Citation rate</CardDescription>
            <CardTitle className="text-3xl">
              {formatPercent(summary.citation_rate)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Competitor share</CardDescription>
            <CardTitle className="text-3xl">
              {formatNumber(summary.competitor_share)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Prompt items</CardDescription>
            <CardTitle className="text-3xl">
              {summary.completed_count}/{summary.prompt_count}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Top cited sources</CardTitle>
            <CardDescription>
              Sources most often captured across the stored prompt results.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {topCitedSources.length ? (
              <div className="space-y-3">
                {topCitedSources.map((source) => (
                  <a
                    key={source.url}
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 transition-colors hover:border-slate-300 hover:bg-slate-50"
                  >
                    <div>
                      <p className="font-medium text-slate-950">
                        {getSourceLabel(source.url)}
                      </p>
                      <p className="text-sm text-slate-500">{source.url}</p>
                    </div>
                    <span className="rounded-full bg-slate-950 px-3 py-1 text-sm font-medium text-white">
                      {source.citation_count}x
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-sm leading-6 text-slate-500">
                No cited sources were stored for this run.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Run metadata</CardTitle>
            <CardDescription>
              Snapshot and storage details for this analysis run.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm text-slate-600">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Started
              </p>
              <p className="mt-1 text-slate-950">{formatDateTime(run.started_at)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Completed
              </p>
              <p className="mt-1 text-slate-950">
                {formatDateTime(run.completed_at)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Rule version
              </p>
              <p className="mt-1 text-slate-950">{run.rule_version}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Snapshot competitors
              </p>
              <p className="mt-1 text-slate-950">{competitorCount}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Failed items
              </p>
              <p className="mt-1 text-slate-950">{summary.failed_count}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Run ID
              </p>
              <p className="mt-1 break-all text-slate-950">{run.id}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {run.error_message ? (
        <Card className="border-red-200 bg-red-50/90">
          <CardHeader>
            <CardTitle className="text-red-950">Run issue</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-red-900">
            {run.error_message}
          </CardContent>
        </Card>
      ) : null}

      <details className="rounded-xl border border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <summary className="cursor-pointer list-none px-6 py-5 text-sm font-medium text-slate-950">
          Debug details
        </summary>
        <div className="space-y-4 border-t border-slate-200/80 px-6 py-5">
          <p className="text-sm leading-6 text-slate-600">
            This section exposes the hidden prompt bucket, prompt text, raw
            output, and parsed JSON for debugging only.
          </p>

          {itemsResult.error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              We could not load the analysis items for this run.
            </div>
          ) : items.length ? (
            items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-950">{item.prompt_key}</p>
                    <p className="text-sm text-slate-500">
                      {formatRunStatus(item.status)}
                    </p>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
                    {item.prompt_bucket}
                  </span>
                </div>

                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Prompt text
                    </p>
                    <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                      {item.prompt_text}
                    </pre>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Raw output
                    </p>
                    <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                      {item.raw_output ?? "Not available"}
                    </pre>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Parsed JSON
                    </p>
                    <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                      {JSON.stringify(item.parsed_output ?? {}, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              No analysis items were stored for this run.
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
