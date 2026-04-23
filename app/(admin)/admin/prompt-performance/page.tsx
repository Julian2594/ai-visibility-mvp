import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listAdminPromptPerformance } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";

type PageProps = {
  searchParams: Promise<{
    prompt?: string;
  }>;
};

function formatScore(value: number | null) {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

export default async function AdminPromptPerformancePage({
  searchParams,
}: PageProps) {
  const { prompt } = await searchParams;
  const rollups = await listAdminPromptPerformance(prompt ?? null);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-amber-200 bg-amber-50 text-amber-900"
        >
          Prompt Performance
        </Badge>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
          Prompt performance rollups
        </h2>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Review rollup windows, usage counts, and quality signals for prompt
          library rows. {prompt ? `Filtered to prompt ${prompt}.` : "Showing every stored rollup."}
        </p>
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Rollup rows</CardTitle>
          <CardDescription>
            Quality, relevance, stability, discrimination, evidence, and
            actionability scores are read directly from
            `prompt_performance_rollups`.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rollups.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-[1500px] divide-y divide-slate-200 text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    <th className="pb-3 pr-4">Prompt</th>
                    <th className="pb-3 pr-4">Set version</th>
                    <th className="pb-3 pr-4">Usage</th>
                    <th className="pb-3 pr-4">Quality</th>
                    <th className="pb-3 pr-4">Relevance</th>
                    <th className="pb-3 pr-4">Stability</th>
                    <th className="pb-3 pr-4">Discrimination</th>
                    <th className="pb-3 pr-4">Evidence</th>
                    <th className="pb-3 pr-4">Actionability</th>
                    <th className="pb-3 pr-4">Evaluator</th>
                    <th className="pb-3">Window</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {rollups.map((rollup) => (
                    <tr key={rollup.id}>
                      <td className="py-4 pr-4 align-top">
                        <div className="max-w-xl space-y-2">
                          <p className="font-medium text-slate-950">
                            {rollup.prompt_text ?? "Prompt row unavailable"}
                          </p>
                          <p className="text-xs text-slate-500">
                            {rollup.prompt_library_id}
                          </p>
                        </div>
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {rollup.prompt_set_version ?? "--"}
                      </td>
                      <td className="py-4 pr-4 align-top font-medium text-slate-950">
                        {rollup.times_used}
                      </td>
                      <td className="py-4 pr-4 align-top">{formatScore(rollup.quality_score)}</td>
                      <td className="py-4 pr-4 align-top">{formatScore(rollup.relevance_score)}</td>
                      <td className="py-4 pr-4 align-top">{formatScore(rollup.stability_score)}</td>
                      <td className="py-4 pr-4 align-top">{formatScore(rollup.discrimination_score)}</td>
                      <td className="py-4 pr-4 align-top">{formatScore(rollup.evidence_richness_score)}</td>
                      <td className="py-4 pr-4 align-top">{formatScore(rollup.actionability_score)}</td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        <div className="space-y-1">
                          <p>{rollup.evaluator_version ?? "--"}</p>
                          <p className="text-xs text-slate-500">
                            {rollup.kpi_schema_version ?? "--"}
                          </p>
                        </div>
                      </td>
                      <td className="py-4 align-top text-slate-700">
                        <div className="space-y-1">
                          <p>
                            {rollup.window_start} to {rollup.window_end}
                          </p>
                          <p className="text-xs text-slate-500">
                            Created {formatDateTime(rollup.created_at)}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              No prompt performance rollups are available for this filter.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
