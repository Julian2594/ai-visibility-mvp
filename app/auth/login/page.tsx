import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/login-form";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import { redirect } from "next/navigation";

export default async function Page() {
  if (hasEnvVars) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      redirect("/dashboard");
    }
  }

  return (
    <AuthShell>
      <div className="w-full max-w-md">
        <LoginForm />
      </div>
    </AuthShell>
  );
}
