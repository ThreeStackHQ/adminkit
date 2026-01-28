# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## What is CodeVier Operations Hub?

CodeVier Operations Hub is a **MoltBot-first internal operations platform** for managing development projects. The primary interface is MoltBot chat, with UI as secondary.

### Core Features
- **MoltBot Integration**: Embedded chat for natural language project management
- **Project Management**: Kanban boards for Projects, Epics, Tasks
- **Full-Stack Provisioning**: GitHub repo → Cloudflare DNS → Coolify (DB + Frontend + Backend)
- **GitHub Sync**: Bi-directional sync of Tasks ↔ Issues, Epics ↔ Milestones

### Business Units
- CodeVier Operations Hub (this platform)
- SolveMatiq
- ServeMatiq

## Quick Start

```bash
# Frontend (port 8080)
npm install
npm run dev

# Backend (port 3001)
cd backend
npm install
npm run dev

# Both together
npm run dev:all
```

## Tech Stack

### Frontend
- Next.js 15 (App Router)
- TypeScript
- Tailwind CSS
- React Query for data fetching
- Zustand for state management

### Backend
- Express.js
- TypeScript
- Drizzle ORM
- PostgreSQL

### Infrastructure
- Coolify for deployments
- Cloudflare for DNS
- GitHub App for repo management

## Directory Structure

```
CodeVierOpsHub/
├── app/                    # Next.js pages
│   ├── page.tsx           # Dashboard with MoltBot chat
│   ├── projects/          # Projects Kanban
│   ├── epics/             # Epics list
│   ├── tasks/             # Tasks board
│   └── settings/          # User settings
├── components/
│   ├── ui/                # Base UI components
│   ├── layout/            # Sidebar, Header
│   └── moltbot/           # MoltBot chat components
├── backend/
│   ├── src/
│   │   ├── server.ts      # Express entry point
│   │   ├── routes/        # API routes
│   │   ├── services/      # Business logic
│   │   └── db/            # Drizzle schema
│   └── drizzle.config.ts
├── lib/                   # Utilities
└── hooks/                 # React hooks
```

## Database Schema (12 tables)

| Table | Description |
|-------|-------------|
| users | User accounts with GitHub tokens |
| business_units | CodeVier, SolveMatiq, ServeMatiq |
| projects | Projects with Coolify/GitHub metadata |
| epics | Linked to GitHub Milestones |
| tasks | Linked to GitHub Issues |
| moltbot_sessions | MoltBot chat sessions |
| moltbot_commands | Command history and results |
| provisioning_jobs | Infrastructure provisioning status |
| webhook_events | GitHub webhook processing |
| project_secrets | Encrypted env vars |
| activity_log | Audit trail |

## API Endpoints

### Projects
- `GET /api/projects` - List all projects
- `GET /api/projects/:id` - Get project details
- `POST /api/projects` - Create project
- `PATCH /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Epics
- `GET /api/epics` - List epics
- `POST /api/epics` - Create epic
- `PATCH /api/epics/:id` - Update epic

### Tasks
- `GET /api/tasks` - List tasks
- `POST /api/tasks` - Create task
- `PATCH /api/tasks/:id` - Update task
- `PATCH /api/tasks/:id/status` - Quick status update

### Provisioning
- `POST /api/provisioning/start` - Start full provisioning
- `GET /api/provisioning/:projectId/status` - Get status
- `POST /api/provisioning/:projectId/retry` - Retry failed step

### MoltBot Webhooks
- `POST /api/webhooks/moltbot/command-started`
- `POST /api/webhooks/moltbot/command-progress`
- `POST /api/webhooks/moltbot/command-completed`
- `POST /api/webhooks/moltbot/command-failed`

## Environment Variables

### Frontend (.env.local)
```
NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3001
```

### Backend (.env)
```
DATABASE_URL=postgres://...
GITHUB_APP_ID=...
GITHUB_WEBHOOK_SECRET=...
COOLIFY_API_URL=https://coolify.codevier.com/api/v1
COOLIFY_API_TOKEN=...
COOLIFY_SERVER_IP=46.224.238.157
CLOUDFLARE_API_TOKEN=...
MOLTBOT_GATEWAY_URL=ws://localhost:18789
```

## Provisioning Flow

```
MoltBot: "create project CustomerPortal for SolveMatiq"
    │
    ├─ 1. Create project record (status: provisioning)
    ├─ 2. Create GitHub repo (private, CodeVier org)
    ├─ 3. Create Cloudflare DNS records
    │      ├─ customerportal.codevier.com → 46.224.238.157
    │      └─ api-customerportal.codevier.com → 46.224.238.157
    ├─ 4. Create Coolify project
    ├─ 5. Create PostgreSQL database
    ├─ 6. Deploy frontend (Next.js)
    ├─ 7. Deploy backend (Express)
    └─ 8. Health check → status: active
```

## Key Differences from Old CodeVier

| Aspect | Old | New |
|--------|-----|-----|
| Primary Interface | Web UI | MoltBot chat |
| Code Size | ~100k lines | ~15-20k target |
| Database Tables | 50+ | 12 |
| AI Orchestration | Agent Rooms | MoltBot skills |
| Idea Capture | Idea Hub | MoltBot conversation |

## Development Guidelines

- TypeScript for all code
- Drizzle ORM for database
- Zod for validation
- Keep files under 500 lines
- No over-engineering - build what's needed
