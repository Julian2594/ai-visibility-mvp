import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export default function Page() {
  return (
    <AuthShell>
      <div className="w-full max-w-md">
        <ForgotPasswordForm />
      </div>
    </AuthShell>
  );
}
