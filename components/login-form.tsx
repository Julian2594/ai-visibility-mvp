"use client";

import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type LoginFormProps = React.ComponentPropsWithoutRef<"div"> & {
  title?: string;
  description?: string;
  submitLabel?: string;
  pendingLabel?: string;
  successTitle?: string;
  successDescription?: string;
  footer?: React.ReactNode;
};

export function LoginForm({
  title = "Sign in",
  description = "Enter your work email and we will send a magic link.",
  submitLabel = "Email me a magic link",
  pendingLabel = "Sending magic link...",
  successTitle = "Check your inbox",
  successDescription = "Your sign-in link will open AI Visibility and take you to the dashboard.",
  footer,
  className,
  ...props
}: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin;
      const redirectTo = new URL("/auth/confirm", siteUrl).toString();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: redirectTo,
          shouldCreateUser: true,
        },
      });
      if (error) throw error;
      setIsSent(true);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  if (isSent) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <Card className="border-slate-200/80 bg-white/95 shadow-lg shadow-slate-200/50">
          <CardHeader className="space-y-4">
            <div className="flex size-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <MailCheck className="size-5" />
            </div>
            <div className="space-y-2">
              <CardTitle className="text-2xl">{successTitle}</CardTitle>
              <CardDescription className="leading-6">
                {successDescription}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>
              We sent the link to{" "}
              <span className="font-medium text-foreground">{email}</span>.
            </p>
            <p>
              If you do not see it in a minute, check your spam folder and try
              again.
            </p>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setIsSent(false);
                setError(null);
              }}
            >
              Use a different email
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="border-slate-200/80 bg-white/95 shadow-lg shadow-slate-200/50">
        <CardHeader>
          <CardTitle className="text-2xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="team@example.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {error ? (
                <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              ) : null}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? pendingLabel : submitLabel}
              </Button>
            </div>
            <div className="mt-4 text-center text-sm text-muted-foreground">
              {footer ?? (
                <>
                  Need a workspace?{" "}
                  <Link
                    href="/auth/sign-up"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    Request access
                  </Link>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
