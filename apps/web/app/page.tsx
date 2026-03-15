import Link from "next/link";
import {
  Database,
  Table2,
  GitBranch,
  Edit3,
  Users,
  Shield,
  Lock,
  CheckCircle2,
  XCircle,
  Minus,
  Zap,
  ArrowRight,
} from "lucide-react";

const FEATURES = [
  {
    icon: Table2,
    title: "Table Browser",
    desc: "Browse and edit any table with a beautiful, sortable data grid. Filter, sort, and search with ease.",
  },
  {
    icon: GitBranch,
    title: "Schema Explorer",
    desc: "Visualize your entire database schema at a glance. Understand relationships and structure instantly.",
  },
  {
    icon: Edit3,
    title: "Row Editor",
    desc: "Edit rows with auto-generated forms. Type-aware inputs for text, numbers, booleans, and dates.",
  },
  {
    icon: Users,
    title: "Team Access",
    desc: "Invite teammates with role-based access control. Owner, Admin, and Viewer roles built in.",
  },
  {
    icon: Shield,
    title: "Audit Log",
    desc: "Track every change with detailed audit trails. Filter by action, table, user, or date range.",
  },
  {
    icon: Lock,
    title: "Encrypted Connections",
    desc: "Your credentials are AES-256 encrypted at rest. We never log or expose your connection strings.",
  },
];

const PLANS = [
  {
    name: "Free",
    price: "$0",
    per: "forever",
    features: ["10,000 queries/month", "1 database connection", "1 team member", "Community support"],
    cta: "Start Free",
    highlight: false,
  },
  {
    name: "Indie",
    price: "$9",
    per: "/month",
    features: ["500,000 queries/month", "5 database connections", "3 team members", "Audit log (30 days)", "Email support"],
    cta: "Start Free Trial",
    highlight: true,
  },
  {
    name: "Team",
    price: "$29",
    per: "/month",
    features: ["Unlimited queries", "20 database connections", "20 team members", "Audit log (1 year)", "SSO / SAML", "Priority support"],
    cta: "Start Free Trial",
    highlight: false,
  },
];

const COMPARISON = [
  {
    feature: "Price",
    adminkit: "$9/mo",
    forest: "$49/mo",
    retool: "$10/user",
    adminkit_win: true,
  },
  { feature: "Setup Time", adminkit: "30 seconds", forest: "Days", retool: "Hours", adminkit_win: true },
  { feature: "Self-serve", adminkit: true, forest: false, retool: true, adminkit_win: false },
  { feature: "Postgres native", adminkit: true, forest: true, retool: "partial", adminkit_win: false },
  { feature: "Audit Log", adminkit: true, forest: true, retool: "partial", adminkit_win: false },
  { feature: "Encrypted creds", adminkit: true, forest: false, retool: false, adminkit_win: true },
  { feature: "Open source", adminkit: "Soon", forest: false, retool: false, adminkit_win: false },
];

function CmpCell({ val }: { val: boolean | string }) {
  if (val === true) return <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-400" />;
  if (val === false) return <XCircle className="mx-auto h-5 w-5 text-slate-600" />;
  if (val === "partial") return <Minus className="mx-auto h-5 w-5 text-amber-400" />;
  return <span className="text-sm text-slate-400">{val}</span>;
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 border-b border-slate-800 bg-slate-950/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20">
              <Database className="h-4 w-4 text-indigo-400" />
            </div>
            <span className="font-semibold text-white">AdminKit</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="#pricing" className="text-sm text-slate-400 hover:text-white transition-colors">
              Pricing
            </Link>
            <Link href="#features" className="text-sm text-slate-400 hover:text-white transition-colors">
              Features
            </Link>
            <Link href="/login" className="text-sm text-slate-400 hover:text-white transition-colors">
              Sign In
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
            >
              Start Free Trial
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-24 text-center">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-400">
          <Zap className="h-3 w-3" />
          Now in Beta
        </div>
        <h1 className="mb-5 text-5xl font-bold leading-tight tracking-tight text-white">
          Your Postgres.{" "}
          <span className="text-indigo-400">Beautiful Admin Panel.</span>
          <br />
          $9/mo.
        </h1>
        <p className="mx-auto mb-8 max-w-xl text-lg text-slate-400">
          Connect your database URL. Get a full-featured admin panel in 30 seconds. Browse tables,
          edit rows, manage teams — without writing a line of code.
        </p>
        <div className="flex items-center justify-center gap-4">
          <Link
            href="/signup"
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            Start Free Trial
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="#features"
            className="rounded-xl border border-slate-700 bg-slate-800 px-6 py-3 font-medium text-slate-300 hover:bg-slate-700 transition-colors"
          >
            View Demo
          </Link>
        </div>

        {/* Dashboard Mockup */}
        <div className="mx-auto mt-14 max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl shadow-indigo-500/5">
          <div className="flex gap-1.5 mb-4">
            <div className="h-3 w-3 rounded-full bg-red-500/60" />
            <div className="h-3 w-3 rounded-full bg-amber-500/60" />
            <div className="h-3 w-3 rounded-full bg-emerald-500/60" />
          </div>
          <div className="flex gap-4">
            {/* Fake sidebar */}
            <div className="w-48 flex-shrink-0 rounded-lg bg-slate-800 p-3">
              <div className="mb-3 flex items-center gap-2">
                <div className="h-5 w-5 rounded bg-indigo-500/30" />
                <div className="h-3 w-20 rounded bg-slate-700" />
              </div>
              {["users", "posts", "comments", "sessions"].map((t) => (
                <div key={t} className="mb-1 flex items-center gap-2 rounded px-2 py-1">
                  <div className="h-2 w-2 rounded-full bg-indigo-500/60" />
                  <div className="h-2.5 rounded bg-slate-700" style={{ width: `${t.length * 7}px` }} />
                </div>
              ))}
            </div>
            {/* Fake table */}
            <div className="flex-1 rounded-lg bg-slate-800/50 p-3">
              <div className="mb-3 flex gap-2">
                {["id", "name", "email", "created_at"].map((col) => (
                  <div key={col} className="flex-1 rounded bg-slate-700 px-2 py-1">
                    <div className="h-2.5 rounded bg-slate-500" />
                  </div>
                ))}
              </div>
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="mb-1.5 flex gap-2">
                  {[0, 1, 2, 3].map((col) => (
                    <div key={col} className="flex-1 rounded px-2 py-1.5 bg-slate-900/60">
                      <div
                        className="h-2 rounded bg-slate-700"
                        style={{ width: `${50 + Math.sin(row * col + 1) * 30}%` }}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <div className="border-y border-slate-800 bg-slate-900">
        <div className="mx-auto grid max-w-4xl grid-cols-4 divide-x divide-slate-800 py-8">
          {[
            { value: "500+", label: "SaaS teams" },
            { value: "<30s", label: "Setup time" },
            { value: "99.9%", label: "Uptime SLA" },
            { value: "Free", label: "to get started" },
          ].map(({ value, label }) => (
            <div key={label} className="px-8 text-center">
              <p className="text-2xl font-bold text-indigo-400">{value}</p>
              <p className="mt-1 text-sm text-slate-400">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-20">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold text-white">Everything you need</h2>
          <p className="mt-3 text-slate-400">A complete admin panel out of the box. No code required.</p>
        </div>
        <div className="grid grid-cols-3 gap-6">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-xl border border-slate-800 bg-slate-900 p-6 transition-colors hover:border-indigo-500/30"
            >
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10">
                <Icon className="h-5 w-5 text-indigo-400" />
              </div>
              <h3 className="mb-2 text-sm font-semibold text-white">{title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Comparison Table */}
      <section className="mx-auto max-w-4xl px-6 py-4 pb-20">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-bold text-white">Why AdminKit?</h2>
          <p className="mt-3 text-slate-400">Compare the alternatives. The choice is clear.</p>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Feature</th>
                <th className="bg-indigo-500/5 px-6 py-4 text-center text-sm font-semibold text-indigo-400">
                  AdminKit
                </th>
                <th className="px-6 py-4 text-center text-sm font-medium text-slate-400">Forest Admin</th>
                <th className="px-6 py-4 text-center text-sm font-medium text-slate-400">Retool</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row, i) => (
                <tr
                  key={row.feature}
                  className={`border-b border-slate-800/60 ${i % 2 === 0 ? "" : "bg-slate-950/30"}`}
                >
                  <td className="px-6 py-3.5 text-sm text-slate-300">{row.feature}</td>
                  <td className="bg-indigo-500/5 px-6 py-3.5 text-center">
                    <CmpCell val={row.adminkit} />
                  </td>
                  <td className="px-6 py-3.5 text-center">
                    <CmpCell val={row.forest} />
                  </td>
                  <td className="px-6 py-3.5 text-center">
                    <CmpCell val={row.retool} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-6xl px-6 pb-20">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold text-white">Simple, honest pricing</h2>
          <p className="mt-3 text-slate-400">No per-seat fees. No hidden costs. Cancel anytime.</p>
        </div>
        <div className="grid grid-cols-3 gap-6">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`relative rounded-xl border p-8 transition-all ${
                plan.highlight
                  ? "border-indigo-500 bg-indigo-500/5 ring-1 ring-indigo-500 scale-[1.02]"
                  : "border-slate-800 bg-slate-900"
              }`}
            >
              {plan.highlight && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <span className="flex items-center gap-1 rounded-full bg-indigo-500 px-3 py-1 text-xs font-semibold text-white">
                    <Zap className="h-3 w-3" />
                    Most Popular
                  </span>
                </div>
              )}
              <div className="mb-6">
                <p className="text-sm font-medium text-slate-400">{plan.name}</p>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-white">{plan.price}</span>
                  <span className="text-slate-400">{plan.per}</span>
                </div>
              </div>
              <ul className="mb-8 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm text-slate-400">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-indigo-400" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className={`flex w-full items-center justify-center rounded-lg py-2.5 text-sm font-medium transition-colors ${
                  plan.highlight
                    ? "bg-indigo-600 text-white hover:bg-indigo-500"
                    : "border border-slate-700 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="mx-auto mb-20 max-w-4xl px-6">
        <div className="rounded-2xl bg-indigo-600 px-8 py-16 text-center">
          <h2 className="mb-3 text-2xl font-bold text-white">
            Ready to simplify your admin workflow?
          </h2>
          <p className="mb-8 text-indigo-200">
            Join hundreds of SaaS teams who trust AdminKit. Start free, upgrade when you need.
          </p>
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-8 py-3 font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
          >
            Start Free Trial
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-950">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded bg-indigo-500/20">
                <Database className="h-3.5 w-3.5 text-indigo-400" />
              </div>
              <span className="text-sm font-semibold text-white">AdminKit</span>
              <span className="text-sm text-slate-500 ml-2">— Beautiful admin panels for Postgres</span>
            </div>
            <div className="flex items-center gap-6">
              {["Pricing", "Docs", "GitHub", "Twitter"].map((link) => (
                <Link key={link} href="#" className="text-sm text-slate-400 hover:text-white transition-colors">
                  {link}
                </Link>
              ))}
            </div>
          </div>
          <div className="mt-6 border-t border-slate-800 pt-6 text-center">
            <p className="text-xs text-slate-600">
              © {new Date().getFullYear()} AdminKit · Built with ❤️ for indie developers
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
