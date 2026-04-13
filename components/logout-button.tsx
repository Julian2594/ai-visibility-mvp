"use client";

import { createClient } from "@/lib/supabase/client";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function LogoutButton({
  children = "Sign out",
  onClick,
  ...props
}: ButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const logout = async (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) {
      return;
    }

    const supabase = createClient();
    await supabase.auth.signOut();
    startTransition(() => {
      router.replace("/");
      router.refresh();
    });
  };

  return (
    <Button onClick={logout} disabled={isPending} {...props}>
      {isPending ? "Signing out..." : children}
    </Button>
  );
}
