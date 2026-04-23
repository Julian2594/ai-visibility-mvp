import { PromptLibraryActions } from "@/components/admin/prompt-library-actions";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listAdminPromptLibrary } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";

function formatScore(value: number | null) {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

function formatGeography(prompt: {
  geo_scope: string | null;
  geo_name: string | null;
  locale: string | null;
}) {
  const geography = [prompt.geo_scope, prompt.geo_name].filter(Boolean).join(" / ");
  return geography || prompt.locale || "--";
}

function lifecycleClasses(status: string) {
  switch (status) {
    case "active":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "archived":
      return "border-slate-200 bg-slate-100 text-slate-700";
    case "approved":
      return "border-sky-200 bg-sky-50 text-sky-900";
    case "retired":
      return "border-amber-200 bg-amber-50 text-amber-900";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

export default async function AdminPromptLibraryPage() {
  const prompts = await listAdminPromptLibrary();

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-amber-200 bg-amber-50 text-amber-900"
        >
          Prompt Library
        </Badge>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
          Approved prompt memory
        </h2>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Inspect immutable prompt text, targeting metadata, lifecycle status,
          quality signals, and usage without exposing these internals in the
          customer-facing app.
        </p>
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Prompt library rows</CardTitle>
          <CardDescription>
            Archive and reactivate rows here. Prompt text remains immutable once
            a prompt has been used.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {prompts.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-[1400px] divide-y divide-slate-200 text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    <th className="pb-3 pr-4">Prompt</th>
                    <th className="pb-3 pr-4">Sector</th>
                    <th className="pb-3 pr-4">Geography</th>
                    <th className="pb-3 pr-4">Bucket</th>
                    <th className="pb-3 pr-4">Source</th>
                    <th className="pb-3 pr-4">Lifecycle</th>
                    <th className="pb-3 pr-4">Core</th>
                    <th className="pb-3 pr-4">Quality</th>
                    <th className="pb-3 pr-4">Times used</th>
                    <th className="pb-3 pr-4">Last used</th>
                    <th className="pb-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {prompts.map((prompt) => (
                    <tr key={prompt.id}>
                      <td className="py-4 pr-4 align-top">
                        <div className="max-w-xl space-y-2">
                          <p className="whitespace-pre-wrap font-medium text-slate-950">
                            {prompt.prompt_text}
                          </p>
                          <p className="text-xs text-slate-500">{prompt.id}</p>
                        </div>
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {prompt.sector_key ?? "--"}
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {formatGeography(prompt)}
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {prompt.prompt_bucket ?? "--"}
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {prompt.source_type}
                      </td>
                      <td className="py-4 pr-4 align-top">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${lifecycleClasses(
                            prompt.lifecycle_status,
                          )}`}
                        >
                          {prompt.lifecycle_status}
                        </span>
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {prompt.is_core ? "Yes" : "No"}
                      </td>
                      <td className="py-4 pr-4 align-top font-medium text-slate-950">
                        {formatScore(prompt.quality_score)}
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {prompt.times_used}
                      </td>
                      <td className="py-4 pr-4 align-top text-slate-700">
                        {formatDateTime(prompt.last_used_at)}
                      </td>
                      <td className="py-4 align-top">
                        <PromptLibraryActions
                          promptId={prompt.id}
                          lifecycleStatus={prompt.lifecycle_status}
                          performanceHref={`/admin/prompt-performance?prompt=${prompt.id}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              No prompt-library rows have been stored yet.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
