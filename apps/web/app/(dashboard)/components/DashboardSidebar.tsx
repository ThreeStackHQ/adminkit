"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Database,
  Settings,
  Users,
  CreditCard,
  LogOut,
  ChevronDown,
  Plus,
  Circle,
} from "lucide-react";

const DOT_COLORS = ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-cyan-500"];

interface Database {
  id: string;
  name: string;
  colorIdx: number;
}

const MOCK_DATABASES: Database[] = [
  { id: "1", name: "production-db", colorIdx: 0 },
  { id: "2", name: "staging-db", colorIdx: 1 },
  { id: "3", name: "analytics-db", colorIdx: 2 },
];

const NAV_ITEMS = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/team", label: "Team", icon: Users },
  { href: "/billing", label: "Billing", icon: CreditCard },
];

export default function DashboardSidebar({ userEmail }: { userEmail?: string }) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-slate-900 border-r border-slate-800">
      {/* Logo + Workspace */}
      <div className="flex flex-col gap-0 border-b border-slate-800">
        <div className="flex items-center gap-2.5 px-5 pt-5 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20">
            <Database className="h-4 w-4 text-indigo-400" />
          </div>
          <span className="text-base font-semibold text-white">AdminKit</span>
        </div>
        <button className="flex items-center justify-between px-5 py-2.5 text-sm text-slate-300 hover:bg-slate-800 transition-colors">
          <span className="font-medium">My Workspace</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
        </button>
      </div>

      {/* Databases */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Databases
        </p>
        <div className="space-y-0.5">
          {MOCK_DATABASES.map((db) => (
            <Link
              key={db.id}
              href={`/workspace/db/${db.id}/public`}
              className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors ${
                pathname.includes(db.id)
                  ? "bg-indigo-500/10 text-indigo-400"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Circle className={`h-2 w-2 fill-current ${DOT_COLORS[db.colorIdx]?.replace("bg-", "text-") ?? "text-slate-500"}`} />
              <span className="truncate">{db.name}</span>
            </Link>
          ))}
          <Link
            href="/connections/new"
            className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Database</span>
          </Link>
        </div>
      </div>

      {/* Bottom Nav */}
      <div className="border-t border-slate-800 px-3 py-3 space-y-0.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors ${
              pathname === href
                ? "bg-indigo-500/10 text-indigo-400"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </Link>
        ))}
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-red-400 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
        {userEmail && (
          <div className="mt-2 px-2 py-2 border-t border-slate-800">
            <p className="text-xs text-slate-500 truncate">{userEmail}</p>
          </div>
        )}
      </div>
    </aside>
  );
}
