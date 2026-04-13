import { ProjectCreateCard } from "@/components/projects/project-create-card";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

type ProjectRow = {
  id: string;
  name: string;
  target_type: string;
  website_url: string | null;
  category: string | null;
  market: string | null;
  country: string | null;
  description: string | null;
  aliases: string[] | null;
  updated_at: string;
};

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(
      "id, name, target_type, website_url, category, market, country, description, aliases, updated_at",
    )
    .order("updated_at", { ascending: false });

  const projects = (data ?? []) as ProjectRow[];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-emerald-200 bg-emerald-50 text-emerald-900"
        >
          Projects
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
          Create and manage tracked targets
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Each project stores the target context that competitor suggestions and
          later analysis runs depend on.
        </p>
      </div>

      <ProjectCreateCard />

      {error ? (
        <Card className="border-red-200 bg-red-50/90">
          <CardHeader>
            <CardTitle className="text-red-950">
              We could not load the projects list.
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-red-900">
            Confirm the `projects` table and its RLS policies are available for
            the authenticated user.
          </CardContent>
        </Card>
      ) : projects.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {projects.map((project) => (
            <Card
              key={project.id}
              className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50"
            >
              <CardHeader className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl text-slate-950">
                      {project.name}
                    </CardTitle>
                    <CardDescription className="capitalize">
                      {project.target_type}
                    </CardDescription>
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatDateTime(project.updated_at)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 text-sm leading-6 text-slate-600">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Website
                    </p>
                    <p className="mt-1 break-all">
                      {project.website_url ?? "Not added"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Category
                    </p>
                    <p className="mt-1">{project.category ?? "Not set"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Market
                    </p>
                    <p className="mt-1">{project.market ?? "Not set"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Country
                    </p>
                    <p className="mt-1">{project.country ?? "Not set"}</p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Description
                  </p>
                  <p className="mt-1">
                    {project.description ?? "No description added yet."}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Aliases
                  </p>
                  <p className="mt-1">
                    {project.aliases?.length
                      ? project.aliases.join(", ")
                      : "No aliases saved"}
                  </p>
                </div>

                <div className="flex justify-end">
                  <Link
                    href={`/projects/${project.id}`}
                    className="inline-flex items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
                  >
                    Open project
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="border-dashed border-slate-300 bg-white/90">
          <CardHeader>
            <CardTitle>No projects yet</CardTitle>
            <CardDescription>
              Create your first project above to unlock competitor suggestions
              and project-level analysis.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
