import { AdminNavigation } from "@/components/admin/admin-navigation";
import { LogoutButton } from "@/components/logout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireAdminSession } from "@/lib/admin-access";
import Link from "next/link";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminSession();

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f4f7f1_0%,#ffffff_100%)]">
      <div className="mx-auto max-w-[1440px] px-6 py-6 md:px-8">
        <div className="grid gap-6">
          <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
            <CardContent className="flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <Badge
                  variant="outline"
                  className="border-amber-200 bg-amber-50 text-amber-900"
                >
                  Internal Admin
                </Badge>
                <div className="space-y-1">
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                    Full V3 Prompt Management
                  </h1>
                  <p className="max-w-3xl text-sm leading-6 text-slate-600">
                    Internal-only surfaces for prompt memory, candidates,
                    performance, optimizer review, and run debugging.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  Signed in as{" "}
                  <span className="font-medium text-slate-950">
                    {session.email}
                  </span>
                </div>
                <Button asChild variant="outline">
                  <Link href="/dashboard">Back to dashboard</Link>
                </Button>
                <LogoutButton variant="outline">Sign out</LogoutButton>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Card className="h-fit border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
              <CardContent className="p-4">
                <AdminNavigation />
              </CardContent>
            </Card>

            <main className="min-w-0">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
