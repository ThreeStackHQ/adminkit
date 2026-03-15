"use client";

import { useState } from "react";
import { CreditCard, Loader2, CheckCircle2, Zap } from "lucide-react";

const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    per: "forever",
    queries: "10,000 / mo",
    databases: "1 database",
    users: "1 user",
    features: ["10,000 queries/month", "1 database connection", "1 team member", "Community support"],
    highlight: false,
  },
  {
    id: "indie",
    name: "Indie",
    price: "$9",
    per: "/month",
    queries: "500,000 / mo",
    databases: "5 databases",
    users: "3 users",
    features: ["500,000 queries/month", "5 database connections", "3 team members", "Audit log (30 days)", "Email support"],
    highlight: true,
  },
  {
    id: "team",
    name: "Team",
    price: "$29",
    per: "/month",
    queries: "Unlimited",
    databases: "20 databases",
    users: "20 users",
    features: ["Unlimited queries", "20 database connections", "20 team members", "Audit log (1 year)", "SSO / SAML", "Priority support"],
    highlight: false,
  },
];

export default function BillingPage() {
  const [currentPlan] = useState("free");
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

  const usageQueries = 1247;
  const usageLimit = 10000;
  const usagePercent = Math.round((usageQueries / usageLimit) * 100);

  const handleUpgrade = async (planId: string) => {
    setUpgrading(planId);
    try {
      const res = await fetch("/api/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planId }),
      });
      if (res.ok) {
        const data = await res.json() as { url?: string };
        if (data.url) window.location.href = data.url;
      }
    } catch {
      // ignore
    } finally {
      setUpgrading(null);
    }
  };

  const handlePortal = async () => {
    setPortalLoading(true);
    try {
      const res = await fetch("/api/stripe/portal");
      if (res.ok) {
        const data = await res.json() as { url?: string };
        if (data.url) window.location.href = data.url;
      }
    } catch {
      // ignore
    } finally {
      setPortalLoading(false);
    }
  };

  return (
    <div className="px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Billing &amp; Usage</h1>
        <p className="mt-1 text-sm text-slate-400">Manage your subscription and usage</p>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-6">
        {/* Current Plan */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current Plan</p>
              <div className="mt-2 flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-indigo-500/10 px-2.5 py-1 text-xs font-semibold text-indigo-400">
                  FREE
                </span>
                <span className="text-xl font-bold text-white">$0</span>
                <span className="text-sm text-slate-400">/ forever</span>
              </div>
            </div>
            <CreditCard className="h-5 w-5 text-slate-600" />
          </div>
          <button
            onClick={() => void handlePortal()}
            disabled={portalLoading}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            {portalLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Manage Billing
          </button>
        </div>

        {/* Usage */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Usage This Month</p>
          <div className="mb-3">
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="text-slate-300">Queries</span>
              <span className="text-white font-medium">
                {usageQueries.toLocaleString()} <span className="text-slate-500">/ {usageLimit.toLocaleString()}</span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700">
              <div
                className="h-2 rounded-full bg-indigo-500 transition-all"
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">{usagePercent}% of monthly limit used</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-800 p-3">
              <p className="text-xs text-slate-500">Tables browsed</p>
              <p className="mt-1 text-sm font-semibold text-white">84</p>
            </div>
            <div className="rounded-lg bg-slate-800 p-3">
              <p className="text-xs text-slate-500">Exports</p>
              <p className="mt-1 text-sm font-semibold text-white">12</p>
            </div>
          </div>
        </div>
      </div>

      {/* Pricing Cards */}
      <h2 className="mb-4 text-sm font-semibold text-white">Upgrade Your Plan</h2>
      <div className="grid grid-cols-3 gap-5">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`relative rounded-xl border p-6 transition-all ${
              plan.highlight
                ? "border-indigo-500 bg-indigo-500/5 ring-1 ring-indigo-500"
                : "border-slate-800 bg-slate-900"
            }`}
          >
            {plan.highlight && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <span className="flex items-center gap-1 rounded-full bg-indigo-500 px-3 py-0.5 text-xs font-semibold text-white">
                  <Zap className="h-3 w-3" />
                  Most Popular
                </span>
              </div>
            )}
            <div className="mb-4">
              <p className="text-sm font-semibold text-slate-300">{plan.name}</p>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-bold text-white">{plan.price}</span>
                <span className="text-sm text-slate-400">{plan.per}</span>
              </div>
            </div>
            <ul className="mb-6 space-y-2">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-slate-400">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-indigo-400" />
                  {f}
                </li>
              ))}
            </ul>
            {plan.id === currentPlan ? (
              <button
                disabled
                className="w-full rounded-lg border border-slate-700 py-2 text-sm text-slate-500 cursor-default"
              >
                Current Plan
              </button>
            ) : (
              <button
                onClick={() => void handleUpgrade(plan.id)}
                disabled={upgrading === plan.id}
                className={`flex w-full items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                  plan.highlight
                    ? "bg-indigo-600 text-white hover:bg-indigo-500"
                    : "border border-slate-700 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {upgrading === plan.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upgrade
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
