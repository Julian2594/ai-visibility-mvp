"use client";

import { LogoutButton } from "@/components/logout-button";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  FolderKanban,
  LayoutDashboard,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navigationItems = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/projects",
    label: "Projects",
    icon: FolderKanban,
  },
  {
    href: "/runs",
    label: "Runs",
    icon: BarChart3,
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
  },
];

export function AppNavigation({ userEmail }: { userEmail: string }) {
  const pathname = usePathname();

  return (
    <aside className="border-b border-slate-200/80 bg-white/80 backdrop-blur md:flex md:w-72 md:flex-col md:border-b-0 md:border-r">
      <div className="flex flex-col gap-6 p-6">
        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="text-sm font-semibold uppercase tracking-[0.28em] text-slate-700"
          >
            AI Visibility
          </Link>
          <p className="text-sm leading-6 text-slate-500">
            Visibility reporting for AI recommendations.
          </p>
        </div>

        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {navigationItems.map(({ href, label, icon: Icon }) => {
            const isActive =
              pathname === href ||
              (href !== "/dashboard" && pathname.startsWith(href));

            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "inline-flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-slate-950 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
                )}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 md:mt-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            Signed in
          </p>
          <p className="mt-2 truncate text-sm font-medium text-slate-950">
            {userEmail}
          </p>
          <LogoutButton variant="outline" className="mt-4 w-full">
            Sign out
          </LogoutButton>
        </div>
      </div>
    </aside>
  );
}
