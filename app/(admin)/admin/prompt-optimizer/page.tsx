import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAdminPromptOptimizerReport } from "@/lib/admin-data";

function formatScore(value: number | null) {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

export default async function AdminPromptOptimizerPage() {
  const optimizerReport = await getAdminPromptOptimizerReport();

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-amber-200 bg-amber-50 text-amber-900"
        >
          Prompt Optimizer
        </Badge>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
          Optimizer recommendations
        </h2>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Review prompt-level and coverage recommendations. Core promotion stays
          gated behind explicit new versioned core-set workflows.
        </p>
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Prompt recommendations</CardTitle>
          <CardDescription>
            Optimizer version {optimizerReport.optimizer_version}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {optimizerReport.prompt_recommendations.length ? (
            optimizerReport.prompt_recommendations.map((recommendation) => (
              <div
                key={recommendation.prompt.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-4xl space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
                        {recommendation.action}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
                        Confidence {recommendation.confidence.toFixed(2)}
                      </span>
                    </div>
                    <p className="font-medium text-slate-950">
                      {recommendation.prompt.prompt_text}
                    </p>
                    <p className="text-sm leading-6 text-slate-600">
                      {recommendation.reason}
                    </p>
                  </div>

                  <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                    <p>Bucket: {recommendation.prompt.prompt_bucket ?? "--"}</p>
                    <p>Sector: {recommendation.prompt.sector_key ?? "--"}</p>
                    <p>Times used: {recommendation.prompt.times_used}</p>
                    <p>Quality: {formatScore(recommendation.prompt.quality_score)}</p>
                    <p>Stability: {formatScore(recommendation.prompt.stability_score)}</p>
                    <p>Relevance: {formatScore(recommendation.prompt.relevance_score)}</p>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Required admin action
                    </p>
                    <p className="mt-2">{recommendation.required_admin_action}</p>
                    {recommendation.notes ? (
                      <p className="mt-2 text-slate-600">{recommendation.notes}</p>
                    ) : null}
                  </div>

                  <details className="rounded-xl border border-slate-200 bg-white">
                    <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-slate-950">
                      Optimizer explanation
                    </summary>
                    <div className="border-t border-slate-200 px-4 py-3">
                      <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                        {JSON.stringify(
                          {
                            explanation: recommendation.explanation,
                            governance: recommendation.governance,
                            recommended_prompt_set_key:
                              recommendation.recommended_prompt_set_key,
                            recommended_prompt_bucket:
                              recommendation.recommended_prompt_bucket,
                            projected_quality_score:
                              recommendation.projected_quality_score,
                          },
                          null,
                          2,
                        )}
                      </pre>
                    </div>
                  </details>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              No optimizer prompt recommendations are available yet.
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Coverage recommendations</CardTitle>
          <CardDescription>
            Gaps where exploratory prompt coverage still looks thin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {optimizerReport.coverage_recommendations.length ? (
            optimizerReport.coverage_recommendations.map((recommendation) => (
              <div
                key={`${recommendation.scope}-${recommendation.sector_key ?? "all"}-${recommendation.prompt_bucket}`}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
                        {recommendation.action}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
                        {recommendation.scope}
                      </span>
                    </div>
                    <p className="text-sm leading-6 text-slate-600">
                      {recommendation.reason}
                    </p>
                  </div>

                  <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                    <p>Sector: {recommendation.sector_key ?? "All sectors"}</p>
                    <p>Bucket: {recommendation.prompt_bucket}</p>
                    <p>Active prompts: {recommendation.active_prompt_count}</p>
                    <p>Total uses: {recommendation.total_times_used}</p>
                  </div>
                </div>

                <p className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">
                  {recommendation.required_admin_action}
                </p>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              No coverage recommendations are available right now.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
