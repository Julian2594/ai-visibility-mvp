import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f4f7f1_0%,#f7f8f6_45%,#ffffff_100%)]">
      <div className="mx-auto grid min-h-screen max-w-6xl gap-12 px-6 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-10">
        <div className="space-y-8">
          <Link
            href="/"
            className="text-sm font-semibold uppercase tracking-[0.28em] text-slate-700"
          >
            AI Visibility
          </Link>
          <div className="space-y-5">
            <Badge
              variant="outline"
              className="border-emerald-200 bg-emerald-50 text-emerald-900"
            >
              Magic-link access
            </Badge>
            <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
              Measure how often AI assistants recommend you.
            </h1>
            <p className="max-w-xl text-lg leading-8 text-slate-600">
              Sign in with one email link, land in the dashboard, and keep the
              prompt engine hidden behind the server.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-slate-200/80 bg-white/80 shadow-sm shadow-slate-200/50">
              <CardContent className="space-y-3 p-5">
                <ShieldCheck className="size-5 text-slate-900" />
                <h2 className="text-sm font-semibold text-slate-950">
                  Protected by default
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  Authenticated pages use Supabase SSR cookies and redirect
                  unauthenticated traffic to sign-in.
                </p>
              </CardContent>
            </Card>
            <Card className="border-slate-200/80 bg-white/80 shadow-sm shadow-slate-200/50">
              <CardContent className="space-y-3 p-5">
                <Sparkles className="size-5 text-slate-900" />
                <h2 className="text-sm font-semibold text-slate-950">
                  Prompt text stays hidden
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  The shell is designed for customer-facing reporting, not for
                  exposing internal prompt construction.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
        <div className="flex items-center justify-center">{children}</div>
      </div>
    </main>
  );
}
