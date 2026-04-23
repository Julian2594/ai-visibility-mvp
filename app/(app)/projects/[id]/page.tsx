import { ClientReportView } from "@/components/report/client-report-view";
import { ProjectDetailClient } from "@/components/projects/project-detail-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildClientReport,
  normalizeRunSummary,
} from "@/lib/analysis-results";
import { loadProjectMetricSnapshot, loadRunMethodologyDetails } from "@/lib/dashboard";
import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
};

type LatestRunRow = {
  id: string;
  summary_json: unknown;
  kpi_schema_version: string;
  completed_at: string | null;
  created_at: string;
};

export default async function ProjectDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [{ id }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const supabase = await createClient();

  const [projectResult, competitorsResult, latestRunResult, projectMetric] =
    await Promise.all([
      supabase
        .from("projects")
        .select(
          "id, target_type, name, website_url, category, market, country, description, aliases, created_at, updated_at",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("competitors")
        .select("id, name, website_url, aliases, created_at, updated_at")
        .eq("project_id", id)
        .order("created_at", { ascending: true }),
      supabase
        .from("analysis_runs")
        .select(
          "id, summary_json, kpi_schema_version, completed_at, created_at",
        )
        .eq("project_id", id)
        .in("status", ["completed", "completed_with_errors"])
        .order("completed_at", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1),
      loadProjectMetricSnapshot(supabase, id),
    ]);

  if (projectResult.error || competitorsResult.error) {
    return (
      <Card className="border-red-200 bg-red-50/90">
        <CardHeader>
          <CardTitle className="text-red-950">
            We could not load this project.
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-red-900">
          Confirm the project and competitor data is available for the
          authenticated user, then refresh the page.
        </CardContent>
      </Card>
    );
  }

  if (!projectResult.data) {
    notFound();
  }

  const project = projectResult.data as ProjectRecord;
  const competitors = (competitorsResult.data ?? []) as CompetitorRecord[];
  const latestRun = ((latestRunResult.data ?? [])[0] ?? null) as LatestRunRow | null;
  const runMethodology =
    latestRun?.id ? await loadRunMethodologyDetails(supabase, latestRun.id) : null;
  const report =
    latestRun || projectMetric
      ? buildClientReport({
          summary: latestRun ? normalizeRunSummary(latestRun.summary_json) : null,
          projectMetric,
          methodology: {
            corePromptSetVersion: runMethodology?.prompt_set_version ?? null,
            evaluatorVersion: runMethodology?.evaluator_version ?? null,
            kpiSchemaVersion: latestRun?.kpi_schema_version ?? null,
          },
        })
      : null;

  return (
    <div className="space-y-6">
      {report ? (
        <ClientReportView
          report={report}
          badge="Project report"
          heading={`${project.name} visibility report`}
          description="A simple six-section report for the latest completed analysis of this project."
          actions={
            latestRun ? (
              <Link
                href={`/runs/${latestRun.id}`}
                className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
              >
                Open latest run
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Card className="border-dashed border-slate-300 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>No visibility report yet</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-slate-600">
            Run an analysis after saving competitors to generate the six-section
            client report for this project.
          </CardContent>
        </Card>
      )}

      <ProjectDetailClient
        project={project}
        competitors={competitors}
        created={resolvedSearchParams.created === "1"}
      />
    </div>
  );
}
