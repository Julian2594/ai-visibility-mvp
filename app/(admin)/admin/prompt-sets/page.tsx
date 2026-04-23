import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listAdminPromptSets } from "@/lib/admin-data";

function statusClasses(status: string) {
  switch (status) {
    case "active":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "deprecated":
      return "border-amber-200 bg-amber-50 text-amber-900";
    case "archived":
      return "border-slate-200 bg-slate-100 text-slate-700";
    default:
      return "border-sky-200 bg-sky-50 text-sky-900";
  }
}

export default async function AdminPromptSetsPage() {
  const promptSets = await listAdminPromptSets();

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-amber-200 bg-amber-50 text-amber-900"
        >
          Prompt Sets
        </Badge>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
          Versioned prompt-set membership
        </h2>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Review versioned core, diagnostic, and exploratory sets, including
          membership order and which rows are allowed to count toward the main
          score.
        </p>
      </div>

      {promptSets.length ? (
        promptSets.map((promptSet) => (
          <Card
            key={promptSet.id}
            className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50"
          >
            <CardHeader className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                        promptSet.status,
                      )}`}
                    >
                      {promptSet.status}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                      {promptSet.set_type}
                    </span>
                  </div>
                  <CardTitle>{promptSet.name}</CardTitle>
                  <CardDescription>
                    {promptSet.description ??
                      "No description has been stored for this prompt set."}
                  </CardDescription>
                </div>

                <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Set key
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {promptSet.set_key}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Set version
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {promptSet.set_version}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Members
                    </p>
                    <p className="mt-1 font-medium text-slate-950">
                      {promptSet.members.length}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Compatibility notes
                </p>
                <p className="mt-2 leading-6">
                  {promptSet.compatibility_notes ?? "No compatibility notes stored."}
                </p>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="min-w-[1100px] divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      <th className="pb-3 pr-4">Order</th>
                      <th className="pb-3 pr-4">Prompt membership</th>
                      <th className="pb-3 pr-4">Role</th>
                      <th className="pb-3 pr-4">Bucket</th>
                      <th className="pb-3 pr-4">Counts toward score</th>
                      <th className="pb-3 pr-4">Weight</th>
                      <th className="pb-3">Prompt status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {promptSet.members.map((member) => (
                      <tr key={member.id}>
                        <td className="py-4 pr-4 align-top font-medium text-slate-950">
                          {member.sort_order}
                        </td>
                        <td className="py-4 pr-4 align-top">
                          <div className="max-w-xl space-y-2">
                            <p className="font-medium text-slate-950">
                              {member.prompt_text ?? "Prompt row unavailable"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {member.prompt_library_id}
                            </p>
                          </div>
                        </td>
                        <td className="py-4 pr-4 align-top text-slate-700">
                          {member.role}
                        </td>
                        <td className="py-4 pr-4 align-top text-slate-700">
                          {member.prompt_bucket ?? "--"}
                        </td>
                        <td className="py-4 pr-4 align-top text-slate-700">
                          {member.counts_toward_visibility_score ? "Yes" : "No"}
                        </td>
                        <td className="py-4 pr-4 align-top text-slate-700">
                          {member.weight}
                        </td>
                        <td className="py-4 align-top text-slate-700">
                          {member.prompt_lifecycle_status ?? "--"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <details className="rounded-xl border border-slate-200/80 bg-slate-50/70">
                <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-slate-950">
                  Selection policy JSON
                </summary>
                <div className="border-t border-slate-200/80 px-4 py-3">
                  <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                    {JSON.stringify(promptSet.selection_policy, null, 2)}
                  </pre>
                </div>
              </details>
            </CardContent>
          </Card>
        ))
      ) : (
        <Card className="border-dashed border-slate-300 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardContent className="p-6 text-sm leading-6 text-slate-600">
            No prompt sets have been stored yet.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
