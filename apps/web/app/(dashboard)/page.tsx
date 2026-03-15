import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { Database, Wifi, Clock, HardDrive, Table2, RefreshCw, UserPlus, TestTube, FileDown } from "lucide-react";

const STATS = [
  { label: "Total Tables", value: "24", icon: Table2, color: "text-indigo-400", bg: "bg-indigo-500/10" },
  { label: "Active Connections", value: "3", icon: Wifi, color: "text-emerald-400", bg: "bg-emerald-500/10" },
  { label: "Last Query", value: "2 mins ago", icon: Clock, color: "text-amber-400", bg: "bg-amber-500/10" },
  { label: "DB Size", value: "1.2 GB", icon: HardDrive, color: "text-rose-400", bg: "bg-rose-500/10" },
];

const ACTIVITY = [
  { icon: Table2, action: "Row inserted in", target: "users", time: "2m ago", user: "alice@acme.com", color: "text-indigo-400" },
  { icon: RefreshCw, action: "Schema refreshed for", target: "production-db", time: "15m ago", user: "bob@acme.com", color: "text-emerald-400" },
  { icon: UserPlus, action: "New team member invited:", target: "carol@acme.com", time: "1h ago", user: "alice@acme.com", color: "text-amber-400" },
  { icon: TestTube, action: "Connection tested for", target: "staging-db", time: "3h ago", user: "alice@acme.com", color: "text-cyan-400" },
  { icon: FileDown, action: "Audit log exported by", target: "alice@acme.com", time: "1d ago", user: "alice@acme.com", color: "text-slate-400" },
];

const RECENT_QUERIES = [
  `SELECT * FROM users\nWHERE created_at > NOW() - INTERVAL '7 days'\nLIMIT 100;`,
  `UPDATE subscriptions\nSET status = 'active'\nWHERE trial_ends_at < NOW();`,
  `SELECT table_name, pg_size_pretty(pg_total_relation_size(table_name::text))\nFROM information_schema.tables\nWHERE table_schema = 'public';`,
];

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  return (
    <div className="px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-sm text-slate-400 mt-1">
          Welcome back, {session.user.name ?? session.user.email}
        </p>
      </div>

      {/* Stats Cards */}
      <div className="mb-8 grid grid-cols-4 gap-4">
        {STATS.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex items-center gap-3">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${stat.bg}`}>
                  <Icon className={`h-4 w-4 ${stat.color}`} />
                </div>
                <div>
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="text-lg font-semibold text-white">{stat.value}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main content */}
      <div className="grid grid-cols-3 gap-6">
        {/* Recent Activity */}
        <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Recent Activity</h2>
          <div className="space-y-3">
            {ACTIVITY.map((item, i) => {
              const Icon = item.icon;
              return (
                <div key={i} className="flex items-start gap-3">
                  <div className={`mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-slate-800`}>
                    <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-300">
                      {item.action}{" "}
                      <span className="font-medium text-white">{item.target}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{item.user} · {item.time}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Queries */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Recent Queries</h2>
          <div className="space-y-3">
            {RECENT_QUERIES.map((query, i) => (
              <div key={i} className="rounded-lg bg-slate-800 p-3">
                <pre className="text-xs font-mono text-green-400 whitespace-pre-wrap break-all leading-relaxed">
                  {query}
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
