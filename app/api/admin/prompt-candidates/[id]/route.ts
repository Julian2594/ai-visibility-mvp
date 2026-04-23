import { getAdminRouteSession } from "@/lib/admin-access";
import { createPromptCandidateReview } from "@/lib/prompt-candidate-review";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type PromptCandidateAction = "approve" | "reject" | "promote";

export async function POST(request: Request, { params }: RouteContext) {
  const session = await getAdminRouteSession();

  if (session.status === "unauthenticated") {
    return NextResponse.json(
      { error: "You must be signed in to manage prompt candidates." },
      { status: 401 },
    );
  }

  if (session.status === "forbidden") {
    return NextResponse.json(
      { error: "You do not have access to this admin surface." },
      { status: 403 },
    );
  }

  const { id } = await params;
  const body = (await request.json().catch(() => null)) as
    | {
        action?: PromptCandidateAction;
        reason?: string | null;
      }
    | null;
  const action = body?.action;

  if (action !== "approve" && action !== "reject" && action !== "promote") {
    return NextResponse.json(
      { error: "Choose a valid prompt-candidate action." },
      { status: 400 },
    );
  }

  try {
    const promptCandidateReview = createPromptCandidateReview(createAdminClient());

    if (action === "approve") {
      const candidate = await promptCandidateReview.approveCandidate(id, session.email);
      return NextResponse.json({ candidate });
    }

    if (action === "reject") {
      const reason = body?.reason?.trim();

      if (!reason) {
        return NextResponse.json(
          { error: "A rejection reason is required." },
          { status: 400 },
        );
      }

      const candidate = await promptCandidateReview.rejectCandidate(id, {
        reviewedBy: session.email,
        reason,
      });

      return NextResponse.json({ candidate });
    }

    const promotion = await promptCandidateReview.promoteCandidate(id, {
      reviewedBy: session.email,
    });

    return NextResponse.json({
      ...promotion,
      note:
        "Promotion creates a non-core prompt-library row only. Core changes must go through a new versioned core prompt-set workflow.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "We could not update this prompt candidate.",
      },
      { status: 400 },
    );
  }
}
