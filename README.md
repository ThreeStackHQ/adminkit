# CodeVier Operations Hub

Internal operations platform for managing development projects at CodeVier.

## 🚀 Quick Start

```bash
# Install dependencies
npm install
cd backend && npm install && cd ..

# Run both frontend and backend
npm run dev:all

# Or separately:
npm run dev          # Frontend (port 8080)
cd backend && npm run dev  # Backend (port 3001)
```

## 📋 Features

### Core
- **Dashboard** — Overview met actieve sessies en task board
- **Projects** — Kanban view met provisioning status
- **Epics** — Milestones met progress tracking
- **Tasks** — Full task management met assignees, statuses, time tracking
- **Ideas** — Idea lifecycle: idea → PRD → project → epics → tasks

### Collaboration
- **Quint** — AI agent status en interaction
- **Playground** — Multi-agent chat interface
- **Reviews** — PR review management
- **Reports** — Bug reports en issues

### DevOps
- **Branches** — Branch overview per project
- **Releases** — Release management
- **Meetings** — Meeting recorder met transcripties

### Settings
- **Credentials** — Secure secrets vault
- **API Keys** — Quint API key management
- **AI Models** — Model configuratie

## 🏗️ Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS, React Query |
| Backend | Express.js, TypeScript, Drizzle ORM |
| Database | PostgreSQL (33 tables) |
| Infra | Coolify, Cloudflare, GitHub App |

## 📁 Project Structure

```
CodeVierOpsHub/
├── app/                    # Next.js pages (23 routes)
├── components/             # React components
│   ├── ui/                # Base UI (shadcn/ui)
│   ├── layout/            # Sidebar, Header
│   ├── tasks/             # Task components
│   └── quint/             # Quint status widget
├── backend/
│   ├── src/
│   │   ├── server.ts      # Express entry
│   │   ├── routes/        # 36 route files
│   │   ├── services/      # Business logic
│   │   ├── middleware/    # Auth, audit
│   │   └── db/            # Drizzle schema
│   └── drizzle.config.ts
├── lib/                   # Utilities
├── chrome-extension/      # Meeting recorder extension
└── public/               # Static assets
```

## 🔌 API Overview

### Main Endpoints

| Resource | Endpoints |
|----------|-----------|
| `/api/projects` | CRUD + variables, provisioning |
| `/api/epics` | CRUD + progress |
| `/api/tasks` | CRUD + assignments, time entries |
| `/api/ideas` | CRUD + promote, archive, merge, PRD generation |
| `/api/quint` | Status, keys, coding triggers |
| `/api/reviews` | PR reviews |
| `/api/reports` | Bug reports |
| `/api/audit-logs` | Mutation audit trail |

### Integrations

| Service | Endpoints |
|---------|-----------|
| GitHub | `/api/github/*`, `/api/webhooks/github` |
| Discord | `/api/discord/*` |
| Coolify | `/api/webhooks/coolify` |

## 🔐 Environment Variables

### Frontend (.env.local)
```env
NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3001
```

### Backend (.env)
```env
# Required
DATABASE_URL=postgres://...
JWT_SECRET=...

# GitHub
GITHUB_APP_ID=...
GITHUB_PRIVATE_KEY=...
GITHUB_WEBHOOK_SECRET=...

# Discord
DISCORD_BOT_TOKEN=...
DISCORD_GUILD_ID=...

# Coolify
COOLIFY_API_URL=...
COOLIFY_API_TOKEN=...

# Cloudflare
CLOUDFLARE_API_TOKEN=...
CLOUDFLARE_ZONE_ID=...
```

## 🧪 Development

```bash
# Type checking
npm run typecheck
cd backend && npx tsc --noEmit

# Linting
npm run lint

# Database migrations
cd backend && npm run db:push
```

## 📊 Current Status

- **36** API route files
- **33** database tables
- **23** frontend pages
- **215** Zod validations
- **0** open PRs

## 🔗 Related

- [CLAUDE.md](./CLAUDE.md) — AI agent instructions
- [Chrome Extension](./chrome-extension/README.md) — Meeting recorder

---

Built by CodeVier 🚀
