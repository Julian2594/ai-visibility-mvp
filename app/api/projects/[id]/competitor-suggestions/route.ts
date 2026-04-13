import { suggestCompetitorsForProject } from "@/lib/competitor-suggester";
import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to suggest competitors." },
      { status: 401 },
    );
  }

  const [projectResult, competitorsResult] = await Promise.all([
    supabase
      .from("projects")
      .select(
        "id, target_type, name, website_url, category, market, country, description, aliases, created_at, updated_at",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("competitors")
      .select("id, name, website_url, aliases, created_at, updated_at")
      .eq("project_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (projectResult.error || competitorsResult.error) {
    return NextResponse.json(
      { error: "We could not load this project for competitor suggestions." },
      { status: 500 },
    );
  }

  if (!projectResult.data) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  try {
    const suggestions = await suggestCompetitorsForProject(
      projectResult.data as ProjectRecord,
      (competitorsResult.data ?? []) as CompetitorRecord[],
    );

    return NextResponse.json(suggestions);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "We could not generate competitor suggestions right now.",
      },
      { status: 500 },
    );
  }
}
