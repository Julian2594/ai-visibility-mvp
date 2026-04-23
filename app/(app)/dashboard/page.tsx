import { DashboardV2View } from "@/components/dashboard/dashboard-v2-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadDashboardViewData } from "@/lib/dashboard";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  const viewData = await loadDashboardViewData(supabase);

  if (viewData.errorMessage) {
    return (
      <Card className="border-red-200 bg-red-50/90">
        <CardHeader>
          <CardTitle className="text-red-950">
            We could not load the dashboard.
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-red-900">
          {viewData.errorMessage}
        </CardContent>
      </Card>
    );
  }

  return (
    <DashboardV2View
      report={viewData.report}
      projects={viewData.projects}
      featuredProject={viewData.featuredProject}
      featuredRunId={viewData.featuredRunId}
      featuredRunAt={viewData.featuredRunAt}
    />
  );
}
