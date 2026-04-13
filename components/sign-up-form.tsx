"use client";

import Link from "next/link";
import { LoginForm } from "./login-form";

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  return (
    <LoginForm
      className={className}
      title="Request access"
      description="Use your work email to create or access your workspace with one magic link."
      submitLabel="Send me a magic link"
      pendingLabel="Sending magic link..."
      successTitle="Access link sent"
      successDescription="Once you open the email, we will create your session and send you straight into the dashboard."
      footer={
        <>
          Already have access?{" "}
          <Link
            href="/auth/login"
            className="font-medium text-foreground underline underline-offset-4"
          >
            Sign in
          </Link>
        </>
      }
      {...props}
    />
  );
}
