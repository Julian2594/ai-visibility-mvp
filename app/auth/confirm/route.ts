import { createClient } from "@/lib/supabase/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";

const DEFAULT_NEXT_PATH = "/dashboard";

function getSafeRedirectUrl(request: NextRequest, next: string | null) {
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//")
      ? next
      : DEFAULT_NEXT_PATH;

  return new URL(safeNext, request.url);
}

function getErrorRedirectUrl(request: NextRequest, message: string) {
  const url = new URL("/auth/error", request.url);
  url.searchParams.set("error", message);

  return url;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(getSafeRedirectUrl(request, next));
    }

    return NextResponse.redirect(getErrorRedirectUrl(request, error.message));
  }

  if (token_hash && type) {
    const supabase = await createClient();

    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });
    if (!error) {
      return NextResponse.redirect(getSafeRedirectUrl(request, next));
    }

    return NextResponse.redirect(getErrorRedirectUrl(request, error.message));
  }

  return NextResponse.redirect(
    getErrorRedirectUrl(request, "Missing auth code or token"),
  );
}
