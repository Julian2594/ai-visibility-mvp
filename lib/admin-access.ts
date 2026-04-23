import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/admin";
import { notFound, redirect } from "next/navigation";

export type AdminSession = {
  userId: string;
  email: string;
};

export type AdminRouteSession =
  | {
      status: "authenticated_admin";
      userId: string;
      email: string;
    }
  | {
      status: "unauthenticated";
    }
  | {
      status: "forbidden";
      email: string | null;
    };

export async function requireAdminSession(): Promise<AdminSession> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/auth/login");
  }

  const email = user.email?.trim() ?? "";

  if (!isAdminEmail(email)) {
    notFound();
  }

  return {
    userId: user.id,
    email,
  };
}

export async function getAdminRouteSession(): Promise<AdminRouteSession> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { status: "unauthenticated" };
  }

  const email = user.email?.trim() ?? null;

  if (!isAdminEmail(email)) {
    return {
      status: "forbidden",
      email,
    };
  }

  return {
    status: "authenticated_admin",
    userId: user.id,
    email: email ?? "",
  };
}
