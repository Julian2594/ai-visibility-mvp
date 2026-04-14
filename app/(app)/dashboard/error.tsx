"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl pt-10">
      <Card className="border-slate-200/80 bg-white/95 shadow-lg shadow-slate-200/50">
        <CardHeader>
          <CardTitle className="text-2xl text-slate-950">
            We hit a problem loading the dashboard.
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-6 text-slate-600">
          <p>
            Try the dashboard again or jump to projects while the issue is
            being checked.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button onClick={reset} className="flex-1">
              Try again
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <Link href="/projects">Open projects</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
