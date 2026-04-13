import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type RunRow = {
  id: string;
  project_id: string;
  status: string;
  mode: string;
  rule_version: string;
  created_at: string;
  completed_at: string | null;
  error_message: string | null;
};

export default async function RunsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("analysis_runs")
    .select("id, project_id, status, mode, rule_version, created_at, completed_at, error_message")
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
          Review run history without exposing prompts
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Run history shows status, timing, and rule versions. Exact prompt text
          stays hidden from the normal product UI.
        </p>
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Prompt privacy</CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-slate-600">
          Analysis items still store exact generated prompts server-side for
          traceability, but this shell intentionally does not reveal prompt
          text.
        </CardContent>
      </Card>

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
          {runs.map((run) => (
            <Card
              key={run.id}
              className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50"
            >
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl text-slate-950">
                      {projectNamesById[run.project_id] ?? "Project"}
                    </CardTitle>
                    <CardDescription className="capitalize">
                      {run.status} • {run.mode}
                    </CardDescription>
                  </div>
                  <span className="text-xs text-slate-500">
                    Started {formatDateTime(run.created_at)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm leading-6 text-slate-600">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Rule version
                    </p>
                    <p className="mt-1">{run.rule_version}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Completed
                    </p>
                    <p className="mt-1">{formatDateTime(run.completed_at)}</p>
                  </div>
                  <div className="sm:col-span-2 xl:col-span-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Run ID
                    </p>
                    <p className="mt-1 break-all">{run.id}</p>
                  </div>
                </div>
                {run.error_message ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
                    {run.error_message}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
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
