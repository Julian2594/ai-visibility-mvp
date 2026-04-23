import { ClientReportView } from "@/components/report/client-report-view";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildClientReport,
  formatRunStatus,
  normalizeProjectSnapshot,
  normalizeRunSummary,
} from "@/lib/analysis-results";
import { loadRunMethodologyDetails } from "@/lib/dashboard";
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
  project_snapshot: unknown;
  summary_json: unknown;
  error_message: string | null;
  kpi_schema_version: string;
  completed_at: string | null;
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

export default async function RunDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const runResult = await supabase
    .from("analysis_runs")
    .select(
      "id, project_id, status, project_snapshot, summary_json, error_message, kpi_schema_version, completed_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (runResult.error) {
    return (
      <Card className="border-red-200 bg-red-50/90">
        <CardHeader>
          <CardTitle className="text-red-950">
            We could not load this report.
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-red-900">
          Confirm the run data is available for the authenticated user, then
          refresh the page.
        </CardContent>
      </Card>
    );
  }

  if (!runResult.data) {
    notFound();
  }

  const run = runResult.data as RunRow;
  const snapshot = normalizeProjectSnapshot(run.project_snapshot);
  const summary = normalizeRunSummary(run.summary_json);
  const methodology = await loadRunMethodologyDetails(supabase, run.id);
  const report = buildClientReport({
    summary,
    methodology: {
      corePromptSetVersion: methodology?.prompt_set_version ?? null,
      evaluatorVersion: methodology?.evaluator_version ?? null,
      kpiSchemaVersion: run.kpi_schema_version,
    },
  });
  const projectName = snapshot?.project.name ?? "Project";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 text-emerald-900"
          >
            Run report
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
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
              {projectName}
            </h1>
            <p className="max-w-3xl text-base leading-7 text-slate-600">
              A client-safe six-section view of this saved analysis run.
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

      {run.error_message ? (
        <Card className="border-amber-200 bg-amber-50/90">
          <CardHeader>
            <CardTitle className="text-amber-950">Run note</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-amber-900">
            {run.error_message}
          </CardContent>
        </Card>
      ) : null}

      <ClientReportView
        report={report}
        heading={`${projectName} AI visibility report`}
        description="The main score reflects the consistent core search set only. Supporting searches can add diagnostic insight without changing the main score."
      />
    </div>
  );
}
