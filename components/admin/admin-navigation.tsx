"use client";

import { cn } from "@/lib/utils";
import {
  Blocks,
  FolderSearch2,
  LibraryBig,
  LineChart,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navigationItems = [
  {
    href: "/admin/prompt-library",
    label: "Prompt Library",
    icon: LibraryBig,
  },
  {
    href: "/admin/prompt-sets",
    label: "Prompt Sets",
    icon: Blocks,
  },
  {
    href: "/admin/prompt-candidates",
    label: "Prompt Candidates",
    icon: FolderSearch2,
  },
  {
    href: "/admin/prompt-performance",
    label: "Prompt Performance",
    icon: LineChart,
  },
  {
    href: "/admin/prompt-optimizer",
    label: "Prompt Optimizer",
    icon: Sparkles,
  },
] as const;

export function AdminNavigation() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2 lg:flex-col">
      {navigationItems.map(({ href, label, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "inline-flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
              isActive
                ? "border-slate-950 bg-slate-950 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
