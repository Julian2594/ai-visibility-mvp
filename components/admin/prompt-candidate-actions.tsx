"use client";

import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type CandidateAction = "approve" | "reject" | "promote";

export function PromptCandidateActions({
  candidateId,
  validationStatus,
  reviewStatus,
  promotionStatus,
  hasValidationErrors,
}: {
  candidateId: string;
  validationStatus: string;
  reviewStatus: string;
  promotionStatus: string;
  hasValidationErrors: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<CandidateAction | null>(null);
  const [isPending, startTransition] = useTransition();

  const canApprove =
    validationStatus === "valid" &&
    !hasValidationErrors &&
    reviewStatus !== "approved" &&
    reviewStatus !== "archived";
  const canReject = reviewStatus !== "archived" && promotionStatus !== "promoted";
  const canPromote =
    reviewStatus === "approved" &&
    promotionStatus !== "promoted" &&
    promotionStatus !== "archived";

  function handleAction(action: CandidateAction) {
    let reason: string | null = null;

    if (action === "reject") {
      reason = window.prompt("Rejection reason", "Needs clearer review rationale.");

      if (!reason?.trim()) {
        return;
      }
    }

    setError(null);
    setPendingAction(action);

    startTransition(() => {
      void (async () => {
        try {
          const response = await fetch(`/api/admin/prompt-candidates/${candidateId}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            reason,
          }),
        });
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;

        if (!response.ok) {
          setError(payload?.error ?? "We could not update this candidate.");
          setPendingAction(null);
          return;
        }

        setPendingAction(null);
        router.refresh();
      } catch {
        setError("We could not update this candidate.");
        setPendingAction(null);
      }
      })();
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={!canApprove || isPending}
          onClick={() => handleAction("approve")}
        >
          {pendingAction === "approve" ? "Approving..." : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!canReject || isPending}
          onClick={() => handleAction("reject")}
        >
          {pendingAction === "reject" ? "Rejecting..." : "Reject"}
        </Button>
        <Button
          size="sm"
          disabled={!canPromote || isPending}
          onClick={() => handleAction("promote")}
        >
          {pendingAction === "promote" ? "Promoting..." : "Promote"}
        </Button>
      </div>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
