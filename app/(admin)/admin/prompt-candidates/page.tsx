import { PromptCandidateActions } from "@/components/admin/prompt-candidate-actions";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listAdminPromptCandidates } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import Link from "next/link";

function statusClasses(status: string) {
  switch (status) {
    case "valid":
    case "approved":
    case "promoted":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "invalid":
    case "rejected":
      return "border-red-200 bg-red-50 text-red-900";
    case "archived":
      return "border-slate-200 bg-slate-100 text-slate-700";
    default:
      return "border-amber-200 bg-amber-50 text-amber-900";
  }
}

export default async function AdminPromptCandidatesPage() {
  const candidates = await listAdminPromptCandidates();

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-amber-200 bg-amber-50 text-amber-900"
        >
          Prompt Candidates
        </Badge>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
          Candidate review queue
        </h2>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Review generated prompt candidates, inspect validation failures, and
          promote approved rows into the prompt library without allowing
          one-click core promotion.
        </p>
      </div>

      {candidates.length ? (
        candidates.map((candidate) => (
          <Card
            key={candidate.id}
            className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50"
          >
            <CardHeader className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                        candidate.validation_status,
                      )}`}
                    >
                      Validation {candidate.validation_status}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                        candidate.review_status,
                      )}`}
                    >
                      Review {candidate.review_status}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(
                        candidate.promotion_status,
                      )}`}
                    >
                      Promotion {candidate.promotion_status}
                    </span>
                  </div>
                  <CardTitle className="max-w-4xl leading-8">
                    {candidate.candidate_text}
                  </CardTitle>
                  <CardDescription>
                    Candidate {candidate.id} created {formatDateTime(candidate.created_at)}
                  </CardDescription>
                </div>

                <PromptCandidateActions
                  candidateId={candidate.id}
                  validationStatus={candidate.validation_status}
                  reviewStatus={candidate.review_status}
                  promotionStatus={candidate.promotion_status}
                  hasValidationErrors={candidate.validation_errors.length > 0}
                />
              </div>
            </CardHeader>

            <CardContent className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Generation context
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <p>Sector: {candidate.sector_key ?? "--"}</p>
                    <p>Bucket: {candidate.prompt_bucket ?? "--"}</p>
                    <p>Geo: {candidate.geo_scope ?? "--"} / {candidate.geo_name ?? "--"}</p>
                    <p>Source type: {candidate.source_type}</p>
                    <p>Generator version: {candidate.metadata.generator_version ?? "--"}</p>
                    <p>Seed set version: {candidate.metadata.seed_prompt_set_version ?? "--"}</p>
                  </div>
                  <p className="mt-3 leading-6">
                    {candidate.metadata.generation_reason ?? "No generation reason stored."}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Validation errors
                  </p>
                  {candidate.validation_errors.length ? (
                    <ul className="mt-3 space-y-2">
                      {candidate.validation_errors.map((error) => (
                        <li key={error} className="rounded-lg bg-white px-3 py-2">
                          {error}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3">No validation errors are stored.</p>
                  )}

                  {candidate.rejection_reason ? (
                    <p className="mt-3 rounded-lg bg-white px-3 py-2">
                      Rejection reason: {candidate.rejection_reason}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Review metadata
                  </p>
                  <div className="mt-3 grid gap-3">
                    <p>Reviewed by: {candidate.reviewed_by ?? "--"}</p>
                    <p>Reviewed at: {formatDateTime(candidate.reviewed_at)}</p>
                    <p>
                      Promotion target:{" "}
                      {candidate.promoted_prompt_library_id ? (
                        <Link
                          href={`/admin/prompt-library`}
                          className="font-medium text-slate-950 underline-offset-4 hover:underline"
                        >
                          {candidate.promoted_prompt_library_id}
                        </Link>
                      ) : (
                        "--"
                      )}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Source job
                  </p>
                  {candidate.generation_job ? (
                    <div className="mt-3 grid gap-3">
                      <p>Job type: {candidate.generation_job.job_type}</p>
                      <p>Status: {candidate.generation_job.status}</p>
                      <p>
                        Model:{" "}
                        {candidate.generation_job.model_provider &&
                        candidate.generation_job.model_name
                          ? `${candidate.generation_job.model_provider} / ${candidate.generation_job.model_name}`
                          : "--"}
                      </p>
                      <p>
                        Started: {formatDateTime(candidate.generation_job.created_at)}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3">No generation job was linked to this candidate.</p>
                  )}
                </div>

                <details className="rounded-xl border border-slate-200/80 bg-slate-50/70">
                  <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-slate-950">
                    Candidate metadata JSON
                  </summary>
                  <div className="border-t border-slate-200/80 px-4 py-3">
                    <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-100">
                      {JSON.stringify(candidate.metadata, null, 2)}
                    </pre>
                  </div>
                </details>
              </div>
            </CardContent>
          </Card>
        ))
      ) : (
        <Card className="border-dashed border-slate-300 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardContent className="p-6 text-sm leading-6 text-slate-600">
            No prompt candidates are waiting for review.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
