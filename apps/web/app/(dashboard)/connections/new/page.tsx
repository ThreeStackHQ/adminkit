"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, XCircle, Loader2, Database } from "lucide-react";
import Link from "next/link";
import SchemaBrowser from "../../components/SchemaBrowser";

type TestStatus = "idle" | "testing" | "success" | "error";

export default function NewConnectionPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [connectionUrl, setConnectionUrl] = useState("");
  const [testStatus, setTestStatus] = useState<TestStatus>("idle");
  const [testError, setTestError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const handleTest = async () => {
    setTestStatus("testing");
    setTestError("");
    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionUrl, test: true }),
      });
      if (res.ok) {
        setTestStatus("success");
      } else {
        const data = await res.json() as { error?: string };
        setTestError(data.error ?? "Connection failed");
        setTestStatus("error");
      }
    } catch {
      setTestStatus("error");
      setTestError("Network error — check your URL");
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !connectionUrl.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/databases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, connectionUrl }),
      });
      if (res.ok) {
        const data = await res.json() as { id?: string };
        setSavedId(data.id ?? "new");
        router.push("/");
      }
    } catch {
      // handle error silently
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full px-6 py-8">
      {/* Back */}
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="mx-auto max-w-2xl">
        {/* Title */}
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20">
            <Database className="h-5 w-5 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Connect a Database</h1>
            <p className="text-sm text-slate-400">
              Paste your Postgres connection URL to get started
            </p>
          </div>
        </div>

        {/* Form Card */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8">
          <div className="space-y-5">
            {/* Name */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-300">
                Database Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. production-db"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            {/* Connection URL */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-300">
                Connection URL
              </label>
              <textarea
                value={connectionUrl}
                onChange={(e) => setConnectionUrl(e.target.value)}
                placeholder="postgresql://user:password@host:5432/dbname"
                rows={3}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                required
              />
            </div>

            {/* Test Connection */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => void handleTest()}
                disabled={!connectionUrl.trim() || testStatus === "testing"}
                className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {testStatus === "testing" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Test Connection
              </button>

              {testStatus === "success" && (
                <span className="flex items-center gap-1.5 text-sm text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Connection successful
                </span>
              )}
              {testStatus === "error" && (
                <span className="flex items-center gap-1.5 text-sm text-red-400">
                  <XCircle className="h-4 w-4" />
                  {testError || "Connection failed"}
                </span>
              )}
            </div>

            {/* Save */}
            <button
              onClick={() => void handleSave()}
              disabled={!name.trim() || !connectionUrl.trim() || saving}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Database
            </button>
          </div>
        </div>

        {/* Schema Browser (shown after successful test) */}
        {testStatus === "success" && (
          <div className="mt-8">
            <h2 className="mb-3 text-sm font-semibold text-white">Schema Preview</h2>
            <SchemaBrowser connectionId={savedId ?? undefined} connected={true} />
          </div>
        )}
      </div>
    </div>
  );
}
