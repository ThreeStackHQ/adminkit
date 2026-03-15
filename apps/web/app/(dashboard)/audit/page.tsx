"use client";

import { useState, useMemo } from "react";
import { Filter, Download, ChevronLeft, ChevronRight } from "lucide-react";

type AuditAction = "INSERT" | "UPDATE" | "DELETE" | "SELECT";

interface AuditEntry {
  id: string;
  action: AuditAction;
  table: string;
  user: string;
  ip: string;
  timestamp: string;
}

const ACTION_BADGE: Record<AuditAction, string> = {
  INSERT: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  UPDATE: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  DELETE: "bg-red-500/10 text-red-400 border-red-500/20",
  SELECT: "bg-blue-500/10 text-blue-400 border-blue-500/20",
};

const MOCK_LOGS: AuditEntry[] = [
  { id: "1", action: "INSERT", table: "users", user: "alice@acme.com", ip: "192.168.1.10", timestamp: "2026-03-15 14:32:01" },
  { id: "2", action: "UPDATE", table: "subscriptions", user: "bob@acme.com", ip: "10.0.0.5", timestamp: "2026-03-15 13:18:44" },
  { id: "3", action: "DELETE", table: "sessions", user: "alice@acme.com", ip: "192.168.1.10", timestamp: "2026-03-15 12:05:20" },
  { id: "4", action: "SELECT", table: "posts", user: "carol@acme.com", ip: "172.16.0.3", timestamp: "2026-03-15 11:47:59" },
  { id: "5", action: "INSERT", table: "comments", user: "dave@acme.com", ip: "10.0.0.8", timestamp: "2026-03-15 10:33:12" },
  { id: "6", action: "UPDATE", table: "users", user: "bob@acme.com", ip: "10.0.0.5", timestamp: "2026-03-14 22:15:30" },
  { id: "7", action: "DELETE", table: "posts", user: "alice@acme.com", ip: "192.168.1.10", timestamp: "2026-03-14 19:02:07" },
  { id: "8", action: "INSERT", table: "subscriptions", user: "carol@acme.com", ip: "172.16.0.3", timestamp: "2026-03-14 16:50:44" },
  { id: "9", action: "UPDATE", table: "comments", user: "dave@acme.com", ip: "10.0.0.8", timestamp: "2026-03-14 14:22:18" },
  { id: "10", action: "SELECT", table: "users", user: "alice@acme.com", ip: "192.168.1.10", timestamp: "2026-03-14 09:11:55" },
];

export default function AuditLogPage() {
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<AuditAction | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const filtered = useMemo(() => {
    return MOCK_LOGS.filter((entry) => {
      if (search && !entry.table.includes(search) && !entry.user.includes(search)) return false;
      if (actionFilter && entry.action !== actionFilter) return false;
      if (dateFrom && entry.timestamp < dateFrom) return false;
      if (dateTo && entry.timestamp > dateTo + " 23:59:59") return false;
      return true;
    });
  }, [search, actionFilter, dateFrom, dateTo]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const pageData = filtered.slice((page - 1) * pageSize, page * pageSize);

  const exportCsv = () => {
    const header = "ID,Action,Table,User,IP,Timestamp";
    const rows = filtered.map(
      (e) => `${e.id},${e.action},${e.table},${e.user},${e.ip},"${e.timestamp}"`
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="px-6 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Audit Log</h1>
          <p className="mt-1 text-sm text-slate-400">Track all database operations</p>
        </div>
        <button
          onClick={exportCsv}
          className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search table or user…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="h-9 w-56 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <select
          value={actionFilter}
          onChange={(e) => { setActionFilter(e.target.value as AuditAction | ""); setPage(1); }}
          className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          <option value="">All Actions</option>
          <option value="INSERT">INSERT</option>
          <option value="UPDATE">UPDATE</option>
          <option value="DELETE">DELETE</option>
          <option value="SELECT">SELECT</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
          className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <span className="text-slate-500 text-sm">to</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
          className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800">
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Action</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Table</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">User</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">IP</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {pageData.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-16 text-center">
                  <Filter className="mx-auto mb-2 h-8 w-8 text-slate-700" />
                  <p className="text-sm text-slate-500">No audit logs found</p>
                </td>
              </tr>
            ) : (
              pageData.map((entry, i) => (
                <tr
                  key={entry.id}
                  className={`border-b border-slate-800/50 ${i % 2 === 0 ? "bg-slate-950/30" : ""}`}
                >
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${ACTION_BADGE[entry.action]}`}>
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-300 font-mono">{entry.table}</td>
                  <td className="px-4 py-3 text-sm text-slate-400 max-w-[180px] truncate">{entry.user}</td>
                  <td className="px-4 py-3 text-sm text-slate-500 font-mono">{entry.ip}</td>
                  <td className="px-4 py-3 text-sm text-slate-400">{entry.timestamp}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-slate-500">
          Showing {Math.min((page - 1) * pageSize + 1, filtered.length)}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} entries
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
