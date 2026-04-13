import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <AuthShell>
      <div className="w-full max-w-md">
        <div className="flex flex-col gap-6">
          <Card className="border-slate-200/80 bg-white/95 shadow-lg shadow-slate-200/50">
            <CardHeader>
              <CardTitle className="text-2xl">
                We could not finish signing you in.
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm leading-6 text-muted-foreground">
                {params?.error
                  ? `Supabase returned: ${params.error}`
                  : "An unspecified authentication error occurred."}
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link href="/auth/login">Try again</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/">Back to home</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AuthShell>
  );
}
