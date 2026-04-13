import { ProjectDetailClient } from "@/components/projects/project-detail-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CompetitorRecord, ProjectRecord } from "@/lib/projects";
import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
};

export default async function ProjectDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [{ id }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const supabase = await createClient();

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
    return (
      <Card className="border-red-200 bg-red-50/90">
        <CardHeader>
          <CardTitle className="text-red-950">
            We could not load this project.
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-red-900">
          Confirm the `projects` and `competitors` tables are available for the
          authenticated user, then refresh the page.
        </CardContent>
      </Card>
    );
  }

  if (!projectResult.data) {
    notFound();
  }

  return (
    <ProjectDetailClient
      project={projectResult.data as ProjectRecord}
      competitors={(competitorsResult.data ?? []) as CompetitorRecord[]}
      created={resolvedSearchParams.created === "1"}
    />
  );
}
