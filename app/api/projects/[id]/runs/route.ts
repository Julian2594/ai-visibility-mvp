import { runAnalysisForProject } from "@/lib/analysis-engine";
import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 300;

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
      { error: "You must be signed in to run analysis." },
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
      { error: "We could not load this project for analysis." },
      { status: 500 },
    );
  }

  if (!projectResult.data) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  const project = projectResult.data as ProjectRecord;
  const competitors = (competitorsResult.data ?? []) as CompetitorRecord[];

  if (!competitors.length) {
    return NextResponse.json(
      {
        error:
          "Add at least one saved competitor before running analysis for this project.",
      },
      { status: 400 },
    );
  }

  try {
    const run = await runAnalysisForProject({
      supabase,
      promptStorage: createAdminClient(),
      userId: user.id,
      project,
      competitors,
    });

    return NextResponse.json(
      {
        run: {
          id: run.runId,
          status: run.status,
          summary: run.summary,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "We could not run analysis for this project.",
      },
      { status: 500 },
    );
  }
}
