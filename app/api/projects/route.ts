import { validateProjectPayload, type ProjectFormValues } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to create a project." },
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
    .insert({
      user_id: user.id,
      ...validation.data,
    })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "We could not create the project right now." },
      { status: 500 },
    );
  }

  return NextResponse.json({ project: data }, { status: 201 });
}
