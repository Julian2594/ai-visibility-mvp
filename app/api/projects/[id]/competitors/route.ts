import {
  normalizeCompetitorKey,
  validateCompetitorPayload,
} from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function normalizeName(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function normalizeUrl(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to save competitors." },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => null)) as
    | {
        competitors?: Array<{
          name?: string;
          website_url?: string | null;
        }>;
      }
    | null;

  if (!body?.competitors?.length) {
    return NextResponse.json(
      { error: "At least one competitor is required." },
      { status: 400 },
    );
  }

  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (!project) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  const validations = body.competitors.map((competitor) =>
    validateCompetitorPayload(competitor),
  );
  const invalidIndex = validations.findIndex((result) => !result.data);

  if (invalidIndex >= 0) {
    return NextResponse.json(
      {
        error: "Please fix the competitor details and try again.",
        fieldErrors: validations[invalidIndex].errors,
      },
      { status: 400 },
    );
  }

  const validCompetitors = validations.flatMap((result) =>
    result.data ? [result.data] : [],
  );

  const { data: existingCompetitors, error: existingError } = await supabase
    .from("competitors")
    .select("name, website_url")
    .eq("project_id", id);

  if (existingError) {
    return NextResponse.json(
      { error: "We could not check existing competitors right now." },
      { status: 500 },
    );
  }

  const existingKeys = new Set(
    (existingCompetitors ?? []).map((competitor) =>
      normalizeCompetitorKey(competitor),
    ),
  );
  const existingNames = new Set(
    (existingCompetitors ?? []).map((competitor) =>
      normalizeName(competitor.name),
    ),
  );
  const existingUrls = new Set(
    (existingCompetitors ?? [])
      .map((competitor) => normalizeUrl(competitor.website_url))
      .filter(Boolean),
  );

  const pendingKeys = new Set<string>();
  const rowsToInsert = validCompetitors.filter((competitor) => {
    const key = normalizeCompetitorKey(competitor);
    const normalizedName = normalizeName(competitor.name);
    const normalizedUrl = normalizeUrl(competitor.website_url);

    if (
      existingKeys.has(key) ||
      pendingKeys.has(key) ||
      existingNames.has(normalizedName) ||
      (normalizedUrl && existingUrls.has(normalizedUrl))
    ) {
      return false;
    }

    pendingKeys.add(key);

    return true;
  });

  if (!rowsToInsert.length) {
    return NextResponse.json({
      message: "Those competitors were already saved for this project.",
    });
  }

  const { error: insertError } = await supabase.from("competitors").insert(
    rowsToInsert.map((competitor) => ({
      project_id: id,
      ...competitor,
    })),
  );

  if (insertError) {
    return NextResponse.json(
      { error: "We could not save competitors right now." },
      { status: 500 },
    );
  }

  const skippedCount = validCompetitors.length - rowsToInsert.length;

  return NextResponse.json({
    message:
      skippedCount > 0
        ? `Saved ${rowsToInsert.length} competitor${rowsToInsert.length === 1 ? "" : "s"}. Skipped ${skippedCount} duplicate${skippedCount === 1 ? "" : "s"}.`
        : `Saved ${rowsToInsert.length} competitor${rowsToInsert.length === 1 ? "" : "s"}.`,
  });
}
