import { AuthShell } from "@/components/auth-shell";
import { UpdatePasswordForm } from "@/components/update-password-form";

export default function Page() {
  return (
    <AuthShell>
      <div className="w-full max-w-md">
        <UpdatePasswordForm />
      </div>
    </AuthShell>
  );
}
