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

type ProjectRow = {
  id: string;
  name: string;
  target_type: string;
  website_url: string | null;
  category: string | null;
  market: string | null;
  country: string | null;
  updated_at: string;
};

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, target_type, website_url, category, market, country, updated_at")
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
          Track every target in one place
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          Projects capture the website, service, product, or brand the user
          wants to measure before competitor review and analysis.
        </p>
      </div>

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
              <CardContent className="grid gap-4 text-sm leading-6 text-slate-600 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Website
                  </p>
                  <p className="mt-1">{project.website_url ?? "Not added"}</p>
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
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="border-dashed border-slate-300 bg-white/90">
          <CardHeader>
            <CardTitle>No projects yet</CardTitle>
            <CardDescription>
              Projects will appear here once a signed-in user creates their
              first target.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
