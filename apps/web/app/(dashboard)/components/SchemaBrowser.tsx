"use client";

import { useState, useEffect, useCallback } from "react";
import { ChevronRight, ChevronDown, Table2, RefreshCw, Wifi, WifiOff } from "lucide-react";

type SchemaMap = Record<string, { tables: string[] }>;

const MOCK_SCHEMA: SchemaMap = {
  public: { tables: ["users", "posts", "comments", "sessions", "subscriptions"] },
  auth: { tables: ["tokens", "oauth_accounts", "verification_codes"] },
  analytics: { tables: ["events", "page_views"] },
};

interface SchemaBrowserProps {
  connectionId?: string;
  connected?: boolean;
}

export default function SchemaBrowser({ connectionId, connected = false }: SchemaBrowserProps) {
  const [schema, setSchema] = useState<SchemaMap>(MOCK_SCHEMA);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ public: true });
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const totalTables = Object.values(schema).reduce((acc, s) => acc + s.tables.length, 0);
  const schemaCount = Object.keys(schema).length;

  const fetchSchema = useCallback(async () => {
    if (!connectionId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/connections/${connectionId}/schema`);
      if (res.ok) {
        const data = await res.json() as SchemaMap;
        setSchema(data);
      }
    } catch {
      // keep mock
    } finally {
      setLoading(false);
    }
  }, [connectionId]);

  useEffect(() => {
    void fetchSchema();
  }, [fetchSchema]);

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          {connected ? (
            <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Wifi className="h-3.5 w-3.5" />
              Connected
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <WifiOff className="h-3.5 w-3.5" />
              Disconnected
            </span>
          )}
          <span className="text-xs text-slate-600">·</span>
          <span className="text-xs text-slate-500">
            {schemaCount} schema{schemaCount !== 1 ? "s" : ""}, {totalTables} tables
          </span>
        </div>
        <button
          onClick={() => void fetchSchema()}
          disabled={loading}
          className="text-slate-400 hover:text-white transition-colors disabled:opacity-40"
          title="Refresh schema"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Tree */}
      <div className="overflow-y-auto p-2">
        {Object.entries(schema).map(([schemaName, { tables }]) => (
          <div key={schemaName}>
            <button
              onClick={() => setExpanded((e) => ({ ...e, [schemaName]: !e[schemaName] }))}
              className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              {expanded[schemaName] ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span>{schemaName}</span>
              <span className="ml-auto text-xs text-slate-600">{tables.length}</span>
            </button>
            {expanded[schemaName] && (
              <div className="ml-4 mt-0.5 space-y-0.5">
                {tables.map((tbl) => (
                  <button
                    key={tbl}
                    onClick={() => setSelected(tbl)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors ${
                      selected === tbl
                        ? "bg-indigo-500/10 text-indigo-400"
                        : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5 flex-shrink-0" />
                    <span className="truncate">{tbl}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
