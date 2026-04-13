import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  LayoutDashboard,
  Search,
} from "lucide-react";
import Link from "next/link";

const valueCards = [
  {
    title: "Track AI recommendations",
    description: "See how often your business appears in ChatGPT-style answers.",
    icon: BarChart3,
  },
  {
    title: "Benchmark competitors",
    description: "Measure who shows up beside you and how often they win the answer.",
    icon: Search,
  },
  {
    title: "Review results fast",
    description: "Open a simple dashboard for mentions, citations, and saved runs.",
    icon: LayoutDashboard,
  },
];

const steps = [
  {
    title: "Create your project",
    description:
      "Add the website, service, product, or brand you want to measure.",
  },
  {
    title: "Review competitors",
    description:
      "Accept suggested competitors or add your own before running analysis.",
  },
  {
    title: "Check the dashboard",
    description:
      "Compare mention rate, citations, competitor share, and visibility score by run.",
  },
];

const metrics = [
  {
    name: "Mention rate",
    description: "How often your brand is recommended across prompt sets.",
  },
  {
    name: "Citations",
    description: "Which source URLs appear alongside relevant recommendations.",
  },
  {
    name: "Competitor share",
    description: "How often competitors show up in the same answers as you.",
  },
  {
    name: "Visibility score",
    description: "A single score to compare runs and monitor momentum over time.",
  },
];

const dashboardHighlights = [
  "Mentions and ranking across each analysis run",
  "Cited sources attached to recommendation answers",
  "Competitor share to benchmark your category position",
  "Saved run history for repeatable reporting",
];

export default async function Home() {
  let userEmail: string | null = null;

  if (hasEnvVars) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userEmail = user?.email ?? null;
  }

  const primaryHref = userEmail ? "/dashboard" : "/auth/sign-up";
  const primaryLabel = userEmail ? "Open dashboard" : "Create your workspace";
  const secondaryHref = userEmail ? "/runs" : "/auth/login";
  const secondaryLabel = userEmail ? "View run history" : "Use magic link";

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f4f7f1_0%,#f7f8f6_30%,#ffffff_100%)]">
      <div className="mx-auto max-w-6xl px-6 py-6 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between border-b border-slate-200/80 py-4">
          <Link
            href="/"
            className="text-sm font-semibold uppercase tracking-[0.28em] text-slate-700"
          >
            AI Visibility
          </Link>
          <div className="hidden items-center gap-8 text-sm text-slate-600 md:flex">
            <Link href="#how-it-works" className="transition hover:text-slate-950">
              How it works
            </Link>
            <Link href="#metrics" className="transition hover:text-slate-950">
              Metrics
            </Link>
          </div>
          <div className="flex items-center gap-3">
            {userEmail ? (
              <span className="hidden text-sm text-slate-500 lg:inline">
                {userEmail}
              </span>
            ) : (
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link href="/auth/login">Sign in</Link>
              </Button>
            )}
            <Button asChild variant={userEmail ? "outline" : "default"}>
              <Link href={userEmail ? "/dashboard" : "/auth/sign-up"}>
                {userEmail ? "Dashboard" : "Sign up"}
              </Link>
            </Button>
          </div>
        </header>

        <section className="grid gap-12 border-b border-slate-200/80 pb-20 pt-16 lg:grid-cols-[1.12fr_0.88fr] lg:items-center lg:pb-24 lg:pt-20">
          <div className="space-y-8">
            <div className="space-y-5">
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-emerald-900"
              >
                AI visibility tracking for SMEs
              </Badge>
              <div className="space-y-4">
                <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
                  See how often AI assistants recommend your business.
                </h1>
                <p className="max-w-2xl text-lg leading-8 text-slate-600">
                  Track mention rate, citations, competitor share, and
                  visibility score across ChatGPT-style answers, then review
                  every run in one simple dashboard.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="gap-2">
                <Link href={primaryHref}>
                  {primaryLabel}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href={secondaryHref}>{secondaryLabel}</Link>
              </Button>
            </div>

            <div className="space-y-2 text-sm text-slate-600">
              {userEmail ? (
                <p>
                  You&apos;re signed in. Jump back into the dashboard or review
                  your recent runs.
                </p>
              ) : (
                <>
                  <p>
                    Start with a simple sign-up, then come back through the
                    existing sign-in flow whenever you need it.
                  </p>
                  <p>
                    Prefer email access today?{" "}
                    <Link
                      href="/auth/login"
                      className="font-medium text-slate-950 underline underline-offset-4"
                    >
                      Use the magic-link sign-in
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {valueCards.map(({ title, description, icon: Icon }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm shadow-slate-200/50"
                >
                  <Icon className="mb-4 size-5 text-slate-900" />
                  <h2 className="text-sm font-semibold text-slate-950">
                    {title}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <Card className="border-slate-200/80 bg-white/90 shadow-xl shadow-slate-200/50">
            <CardHeader className="space-y-4">
              <Badge
                variant="outline"
                className="w-fit border-slate-200 bg-slate-50 text-slate-700"
              >
                What you review
              </Badge>
              <div className="space-y-3">
                <CardTitle className="text-2xl leading-tight text-slate-950 sm:text-3xl">
                  Clear reporting for AI search visibility.
                </CardTitle>
                <CardDescription className="text-base leading-7 text-slate-600">
                  See where your brand appears, which sources are cited, and how
                  competitors share the answer without adding workflow overhead.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3">
                {dashboardHighlights.map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4"
                  >
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                    <p className="text-sm leading-6 text-slate-700">{item}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/80 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-900">
                  Consistent analysis
                </p>
                <p className="mt-2 text-sm leading-6 text-emerald-950">
                  Prompt logic stays server-side and each run is saved so your
                  reporting stays structured and repeatable.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section
          id="how-it-works"
          className="grid gap-10 border-b border-slate-200/80 py-16 lg:grid-cols-[0.72fr_1.28fr] lg:items-start lg:py-20"
        >
          <div className="space-y-4">
            <Badge
              variant="outline"
              className="border-slate-200 bg-white text-slate-700"
            >
              How it works
            </Badge>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              Simple setup, clear benchmark, fast review.
            </h2>
            <p className="max-w-xl text-base leading-7 text-slate-600">
              The MVP keeps the flow focused: add your business, review
              competitors, run analysis, and check results in the dashboard.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {steps.map(({ title, description }, index) => (
              <Card
                key={title}
                className="border-slate-200/80 bg-white/80 shadow-sm shadow-slate-200/50"
              >
                <CardHeader className="space-y-4">
                  <div className="flex size-10 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
                    {index + 1}
                  </div>
                  <div className="space-y-2">
                    <CardTitle className="text-lg text-slate-950">
                      {title}
                    </CardTitle>
                    <CardDescription className="text-sm leading-6 text-slate-600">
                      {description}
                    </CardDescription>
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>

        <section id="metrics" className="py-16 lg:py-20">
          <Card className="border-slate-200/80 bg-white/90 shadow-lg shadow-slate-200/50">
            <CardHeader className="space-y-4">
              <Badge
                variant="outline"
                className="w-fit border-slate-200 bg-slate-50 text-slate-700"
              >
                Results that matter
              </Badge>
              <div className="space-y-3">
                <CardTitle className="text-3xl tracking-tight text-slate-950 sm:text-4xl">
                  Measure visibility the way buyers experience AI answers.
                </CardTitle>
                <CardDescription className="max-w-3xl text-base leading-7 text-slate-600">
                  Focus on the four metrics that show whether your business is
                  present, cited, and competitive in recommendation-style
                  responses.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {metrics.map(({ name, description }) => (
                  <div
                    key={name}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-5"
                  >
                    <p className="text-sm font-semibold text-slate-950">
                      {name}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {description}
                    </p>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
                <p className="text-sm leading-7 text-slate-600">
                  Every analysis run is saved in the dashboard with its results
                  and project context, so it&apos;s easy to compare visibility
                  over time.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="pb-16 lg:pb-24">
          <div className="rounded-[2rem] bg-slate-950 px-6 py-8 text-white shadow-2xl shadow-slate-300/50 sm:px-8 sm:py-10 lg:px-12 lg:py-12">
            <div className="max-w-3xl space-y-4">
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-slate-300">
                Start tracking
              </p>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Measure how often AI answers recommend your business.
              </h2>
              <p className="text-base leading-7 text-slate-300">
                Set up a project, benchmark competitors, and review visibility
                in a clean dashboard built for repeat analysis.
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="bg-white text-slate-950 hover:bg-slate-100"
              >
                <Link href={primaryHref}>
                  {primaryLabel}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <Link href={secondaryHref}>{secondaryLabel}</Link>
              </Button>
            </div>

            {!userEmail ? (
              <p className="mt-4 text-sm leading-6 text-slate-300">
                Already have access? Sign in with the current email link flow
                and continue to your dashboard.
              </p>
            ) : null}

            {!hasEnvVars ? (
              <p className="mt-4 rounded-xl border border-amber-300/30 bg-amber-100/10 px-4 py-3 text-sm leading-6 text-amber-100">
                Local sign-up and sign-in require the Supabase environment
                variables to be configured.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}
