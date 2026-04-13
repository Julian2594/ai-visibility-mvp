import { AppNavigation } from "@/components/app-navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import { redirect } from "next/navigation";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!hasEnvVars) {
    return (
      <main className="min-h-screen bg-[linear-gradient(180deg,#f4f7f1_0%,#ffffff_100%)] p-6">
        <div className="mx-auto max-w-2xl pt-20">
          <Card className="border-amber-200 bg-amber-50/90">
            <CardHeader>
              <CardTitle className="text-amber-950">
                Supabase keys are required
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-amber-900">
              Add the public Supabase URL and publishable key before opening the
              authenticated app shell.
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/auth/login");
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f5f7f3_0%,#ffffff_100%)]">
      <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col md:flex-row">
        <AppNavigation userEmail={user.email ?? "Signed in user"} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="border-b border-slate-200/80 bg-white/70 px-6 py-4 backdrop-blur md:px-8">
            <p className="text-sm font-medium text-slate-700">AI Visibility</p>
            <p className="text-sm text-slate-500">
              Track projects, run history, and recommendation visibility in one
              protected workspace.
            </p>
          </header>
          <main className="flex-1 p-6 md:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
