import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type ProfileRow = {
  email: string | null;
  full_name: string | null;
  created_at: string | null;
};

export default async function SettingsPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    profileResult,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("email, full_name, created_at").maybeSingle(),
  ]);

  const profile = (profileResult.data ?? null) as ProfileRow | null;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Badge
          variant="outline"
          className="border-emerald-200 bg-emerald-50 text-emerald-900"
        >
          Settings
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
          Workspace access and account details
        </h1>
        <p className="max-w-3xl text-base leading-7 text-slate-600">
          This page keeps the current MVP settings lightweight while documenting
          how authentication and prompt privacy behave.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Authentication</CardTitle>
            <CardDescription>
              Magic-link access is enabled for the app shell.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-6 text-slate-600">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Signed-in email
              </p>
              <p className="mt-1 text-slate-950">{user?.email ?? "Unknown"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Redirect after login
              </p>
              <p className="mt-1 text-slate-950">/dashboard</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Sign-out behavior
              </p>
              <p className="mt-1 text-slate-950">
                Ends the Supabase session and returns the user to the landing
                page.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              Optional information stored in the `profiles` table.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-6 text-slate-600">
            {profileResult.error ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
                We could not load the profile row for this user.
              </p>
            ) : profile ? (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Full name
                  </p>
                  <p className="mt-1 text-slate-950">
                    {profile.full_name ?? "Not set"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Profile email
                  </p>
                  <p className="mt-1 text-slate-950">
                    {profile.email ?? "Not set"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Created
                  </p>
                  <p className="mt-1 text-slate-950">
                    {formatDateTime(profile.created_at)}
                  </p>
                </div>
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3">
                No profile row exists yet for this user. The workspace still
                works with the auth account email alone.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <CardTitle>Prompt privacy and server-side rules</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6 text-slate-600">
          <p>
            Prompt generation rules belong in `config/prompt-rules` and should
            stay server-side only.
          </p>
          <p>
            Every analysis run still stores exact prompts for auditability, but
            the normal user interface keeps that text hidden.
          </p>
          <p>
            OpenAI requests and privileged Supabase keys must never move into
            client-side code.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
