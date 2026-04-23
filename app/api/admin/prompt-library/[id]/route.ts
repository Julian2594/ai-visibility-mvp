import { getAdminRouteSession } from "@/lib/admin-access";
import { createPromptLibrary } from "@/lib/prompt-library";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type PromptLibraryAction = "archive" | "reactivate";

export async function POST(request: Request, { params }: RouteContext) {
  const session = await getAdminRouteSession();

  if (session.status === "unauthenticated") {
    return NextResponse.json(
      { error: "You must be signed in to manage prompt-library rows." },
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
        action?: PromptLibraryAction;
      }
    | null;
  const action = body?.action;

  if (action !== "archive" && action !== "reactivate") {
    return NextResponse.json(
      { error: "Choose a valid prompt-library action." },
      { status: 400 },
    );
  }

  try {
    const promptLibrary = createPromptLibrary(createAdminClient());
    const prompt =
      action === "archive"
        ? await promptLibrary.archivePrompt(id)
        : await promptLibrary.reactivatePrompt(id);

    return NextResponse.json({ prompt });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "We could not update this prompt-library row.",
      },
      { status: 400 },
    );
  }
}
