import type { ClientReport } from "@/lib/analysis-results";
import type { DashboardProjectSummary } from "@/lib/dashboard";
import { formatDateTime } from "@/lib/format";
import { ClientReportView } from "@/components/report/client-report-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";

export function DashboardV2View({
  report,
  projects,
  featuredProject,
  featuredRunId,
  featuredRunAt,
}: {
  report: ClientReport | null;
  projects: DashboardProjectSummary[];
  featuredProject: DashboardProjectSummary | null;
  featuredRunId: string | null;
  featuredRunAt: string | null;
}) {
  const projectLinks = projects.length ? (
    <div className="flex flex-wrap gap-2">
      {projects.map((project) => (
        <Link
          key={project.id}
          href={`/projects/${project.id}`}
          className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950"
        >
          {project.name}
          {project.aiVisibilityScore != null ? ` · ${project.aiVisibilityScore}` : ""}
        </Link>
      ))}
    </div>
  ) : null;

  if (!report || !featuredProject) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-emerald-900">
            Dashboard
          </span>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
            Visibility dashboard
          </h1>
          <p className="max-w-3xl text-base leading-7 text-slate-600">
            Review the latest client-facing visibility report once a completed
            analysis is available.
          </p>
        </div>

        {projectLinks}

        <Card className="border-dashed border-slate-300 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>No completed report yet</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-6 text-slate-600">
            <p>
              Create a project, add competitors, and run an analysis to unlock
              the six-section visibility report here.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/projects"
                className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
              >
                Open projects
              </Link>
              <Link
                href="/runs"
                className="inline-flex items-center justify-center rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
              >
                View run history
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {projectLinks}

      <ClientReportView
        report={report}
        badge="Dashboard"
        heading={`Latest visibility report for ${featuredProject.name}`}
        description="A simple six-section view of how your business is showing up in realistic AI customer searches."
        headerMeta={
          featuredRunAt ? (
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Updated {formatDateTime(featuredRunAt)}
            </p>
          ) : undefined
        }
        actions={
          <>
            <Link
              href={`/projects/${featuredProject.id}`}
              className="inline-flex items-center justify-center rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
            >
              Open project
            </Link>
            {featuredRunId ? (
              <Link
                href={`/runs/${featuredRunId}`}
                className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
              >
                Open run
              </Link>
            ) : null}
          </>
        }
      />
    </div>
  );
}
