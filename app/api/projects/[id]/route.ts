import { validateProjectPayload, type ProjectFormValues } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to update a project." },
      { status: 401 },
    );
  }

  const payload = (await request.json().catch(() => null)) as
    | Partial<ProjectFormValues>
    | null;

  if (!payload) {
    return NextResponse.json(
      { error: "Project details are required." },
      { status: 400 },
    );
  }

  const validation = validateProjectPayload(payload);

  if (!validation.data) {
    return NextResponse.json(
      {
        error: "Please fix the project details and try again.",
        fieldErrors: validation.errors,
      },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("projects")
    .update(validation.data)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "We could not update the project right now." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ project: data });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to delete a project." },
      { status: 401 },
    );
  }

  const { data, error } = await supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "We could not delete the project right now." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Project not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true });
}
