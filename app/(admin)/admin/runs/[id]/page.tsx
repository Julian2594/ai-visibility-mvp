import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAdminRunDetail } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import Link from "next/link";
import { notFound } from "next/navigation";

type PageProps = {
  params: Promise<{ id: string }>;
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

function JsonPanel({
  title,
  value,
}: {
  title: string;
  value: unknown;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {title}
      </p>
      <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
        {JSON.stringify(value ?? {}, null, 2)}
      </pre>
    </div>
  );
}

export default async function AdminRunDebugPage({ params }: PageProps) {
  const { id } = await params;
  const detail = await getAdminRunDetail(id);

  if (!detail) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <Badge
            variant="outline"
            className="border-amber-200 bg-amber-50 text-amber-900"
          >
            Run Debug
          </Badge>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                  detail.run.status,
                )}`}
              >
                {detail.run.status}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                {detail.run.mode}
              </span>
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
              {detail.project_name}
            </h2>
            <p className="max-w-3xl text-base leading-7 text-slate-600">
              Internal run debugging view for hidden prompts, prompt lineage,
              normalized KPI output, score breakdowns, and stored
              `prompt_run_results`.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/runs/${detail.run.id}`}
            className="inline-flex items-center justify-center rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
          >
            Open customer run page
          </Link>
          <Link
            href="/admin/prompt-library"
            className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            Back to admin
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader className="pb-3">
            <CardDescription>Prompt run rows</CardDescription>
            <CardTitle className="text-3xl">
              {detail.prompt_run_results.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader className="pb-3">
            <CardDescription>Rule version</CardDescription>
            <CardTitle className="text-xl">{detail.run.rule_version}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader className="pb-3">
            <CardDescription>KPI schema</CardDescription>
            <CardTitle className="text-xl">
              {detail.run.kpi_schema_version ?? "--"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader className="pb-3">
            <CardDescription>Completed</CardDescription>
            <CardTitle className="text-xl">
              {formatDateTime(detail.run.completed_at)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Score breakdown JSON</CardTitle>
            <CardDescription>
              Run-level V3 scoring payload from `summary_json.v3_score_breakdown`
              or a fallback reconstruction from `prompt_run_results`.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
              {JSON.stringify(detail.run_score_breakdown ?? {}, null, 2)}
            </pre>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Run metadata</CardTitle>
            <CardDescription>
              Snapshot, rule manifest, and stored run identifiers.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm text-slate-600">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Run ID
              </p>
              <p className="mt-1 break-all text-slate-950">{detail.run.id}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Project ID
              </p>
              <p className="mt-1 break-all text-slate-950">{detail.run.project_id}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Started
              </p>
              <p className="mt-1 text-slate-950">{formatDateTime(detail.run.started_at)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Error message
              </p>
              <p className="mt-1 text-slate-950">
                {detail.run.error_message ?? "None"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Rule manifest JSON</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
              {JSON.stringify(detail.rule_manifest_json, null, 2)}
            </pre>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Project snapshot JSON</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
              {JSON.stringify(detail.project_snapshot, null, 2)}
            </pre>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Prompt run results</CardTitle>
          <CardDescription>
            Hidden prompt text, prompt lineage, normalized KPI JSON, and a
            per-row derived score breakdown.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {detail.prompt_run_results.length ? (
            detail.prompt_run_results.map((row) => (
              <details
                key={row.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70"
              >
                <summary className="cursor-pointer list-none px-4 py-4 text-sm font-medium text-slate-950">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p>
                        {row.prompt_set_key} / {row.prompt_set_version} / {row.prompt_role}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {row.prompt_bucket ?? "no bucket"} • {row.id}
                      </p>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
                      Visibility {row.visibility_score ?? "--"}
                    </span>
                  </div>
                </summary>
                <div className="space-y-4 border-t border-slate-200/80 px-4 py-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Hidden prompt text
                    </p>
                    <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                      {row.prompt_text}
                    </pre>
                  </div>

                  <div className="grid gap-4 xl:grid-cols-2">
                    <JsonPanel title="Prompt lineage" value={row.prompt_lineage} />
                    <JsonPanel
                      title="Score breakdown JSON"
                      value={row.derived_score_breakdown}
                    />
                  </div>

                  <div className="grid gap-4 xl:grid-cols-2">
                    <JsonPanel title="Normalized KPI JSON" value={row.evaluator_output} />
                    <JsonPanel
                      title="Model and evaluator metadata"
                      value={{
                        evaluator_version: row.evaluator_version,
                        kpi_schema_version: row.kpi_schema_version,
                        model_provider: row.model_provider,
                        model_name: row.model_name,
                        model_params: row.model_params,
                        created_at: row.created_at,
                      }}
                    />
                  </div>
                </div>
              </details>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              No `prompt_run_results` rows were stored for this run.
            </div>
          )}
        </CardContent>
      </Card>

      {detail.prompt_run_results.length === 0 &&
      detail.compatibility_analysis_items.length ? (
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Compatibility analysis items</CardTitle>
            <CardDescription>
              Fallback debug detail for older runs that do not have
              `prompt_run_results`.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {detail.compatibility_analysis_items.map((item) => (
              <details
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70"
              >
                <summary className="cursor-pointer list-none px-4 py-4 text-sm font-medium text-slate-950">
                  {item.prompt_key} • {item.prompt_bucket}
                </summary>
                <div className="space-y-4 border-t border-slate-200/80 px-4 py-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Hidden prompt text
                    </p>
                    <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                      {item.prompt_text}
                    </pre>
                  </div>
                  <JsonPanel title="Parsed output JSON" value={item.parsed_output} />
                </div>
              </details>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
