# AdminKit

> Auto-generated admin panel for indie SaaS. Connect your Postgres database, get instant CRUD UI. Forest Admin at $9/mo.

## What is AdminKit?

AdminKit connects to your Postgres database, introspects the schema, and automatically generates a clean admin UI — no code required. Manage users, subscriptions, and data with role-based access control and a full audit log.

## Features

- 🔗 **Auto-discover schema** — tables, columns, types, foreign keys
- 📊 **CRUD interface** — list, search, filter, edit, delete rows
- 🔐 **Role-based access** — Viewer / Editor / Admin
- 📋 **Audit log** — every write operation tracked
- 💳 **Stripe billing** — Free / Indie $9/mo / Team $29/mo
- 🔒 **AES-256 encryption** — connection strings encrypted at rest

## Stack

- Next.js 14 (App Router, TypeScript strict)
- TailwindCSS + shadcn/ui + Radix UI
- Drizzle ORM + node-postgres
- NextAuth.js (email magic link + Google)
- Stripe
- PostgreSQL

## Dev

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

## Deploy

```
adminkit.threestack.io
```
