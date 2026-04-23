"use client";

import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type PromptLibraryAction = "archive" | "reactivate";

export function PromptLibraryActions({
  promptId,
  lifecycleStatus,
  performanceHref,
}: {
  promptId: string;
  lifecycleStatus: string;
  performanceHref: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const action: PromptLibraryAction =
    lifecycleStatus === "archived" ? "reactivate" : "archive";

  function handleAction(nextAction: PromptLibraryAction) {
    setError(null);

    startTransition(() => {
      void (async () => {
        try {
          const response = await fetch(`/api/admin/prompt-library/${promptId}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: nextAction,
          }),
        });
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;

        if (!response.ok) {
          setError(payload?.error ?? "We could not update this prompt.");
          return;
        }

        router.refresh();
      } catch {
        setError("We could not update this prompt.");
      }
      })();
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href={performanceHref}>View performance</Link>
        </Button>
        <Button
          size="sm"
          variant={action === "archive" ? "outline" : "default"}
          disabled={isPending}
          onClick={() => handleAction(action)}
        >
          {isPending
            ? "Saving..."
            : action === "archive"
              ? "Archive"
              : "Reactivate"}
        </Button>
      </div>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
