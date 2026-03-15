"use client";

import { usePathname } from "next/navigation";
import { Search } from "lucide-react";

interface DashboardTopbarProps {
  userEmail?: string;
  userName?: string;
}

export default function DashboardTopbar({ userEmail, userName }: DashboardTopbarProps) {
  const pathname = usePathname();

  const segments = pathname.split("/").filter(Boolean);
  const initials = (userName ?? userEmail ?? "U")
    .split(/[\s@]/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <header className="fixed left-64 right-0 top-0 z-20 flex h-14 items-center justify-between border-b border-slate-800 bg-slate-900 px-6">
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-1 text-sm">
        <span className="text-slate-400">AdminKit</span>
        {segments.map((seg, i) => (
          <span key={i} className="flex items-center gap-1">
            <span className="text-slate-600">/</span>
            <span
              className={
                i === segments.length - 1
                  ? "font-medium text-white"
                  : "text-slate-400"
              }
            >
              {decodeURIComponent(seg)}
            </span>
          </span>
        ))}
      </nav>

      {/* Search + Avatar */}
      <div className="flex items-center gap-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Search tables, rows…"
            className="h-8 w-64 rounded-lg border border-slate-700 bg-slate-800 pl-8 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <button className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors">
          {initials || "U"}
        </button>
      </div>
    </header>
  );
}
