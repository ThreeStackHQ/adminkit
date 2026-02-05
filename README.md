# CodeVier Operations Hub

Internal operations platform for managing development projects at CodeVier.

<!-- MCP Tool Test: CV-T112 verified 2025-01-20 - codevier-mcp wrapper works, native injection pending -->

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+ and npm
- **Docker** & Docker Compose (for PostgreSQL)
- **Git**

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/CodeVier/CodeVierOpsHub.git
cd CodeVierOpsHub

# 2. Install dependencies
npm install
cd backend && npm install && cd ..

# 3. Set up environment files
cp .env.example .env.local
cp backend/.env.example backend/.env

# Edit .env.local and backend/.env with your values
# At minimum, set:
# - DATABASE_URL (backend/.env)
# - JWT_SECRET (backend/.env)
# - NEXT_PUBLIC_BACKEND_API_URL (.env.local)

# 4. Start PostgreSQL
docker compose up -d

# 5. Initialize database
cd backend
npm run db:push      # Push schema
npm run db:seed      # Seed with test data
cd ..

# 6. Start development servers
npm run dev:all      # Both frontend + backend

# Or separately:
npm run dev          # Frontend → http://localhost:8080
cd backend && npm run dev  # Backend → http://localhost:3001
```

### First Login

Default credentials (created by seed):
- **Email:** `admin@codevier.com`
- **Password:** `password`

⚠️ Change this immediately in production!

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

## 🏛️ Architecture Overview

### System Design

```
┌─────────────────┐
│   Frontend      │  Next.js 15 (App Router)
│   Port 8080     │  ← User Interface
└────────┬────────┘
         │ HTTP/WS
         ↓
┌─────────────────┐
│   Backend API   │  Express.js + TypeScript
│   Port 3001     │  ← Business Logic
└────────┬────────┘
         │
    ┌────┴─────┬─────────┬──────────┐
    ↓          ↓         ↓          ↓
┌────────┐ ┌────────┐ ┌────────┐ ┌──────────┐
│Postgres│ │ GitHub │ │Coolify │ │ Discord  │
│Database│ │  API   │ │  API   │ │   Bot    │
└────────┘ └────────┘ └────────┘ └──────────┘
```

### Request Flow

1. **User Action** → Frontend (Next.js)
2. **API Call** → Backend (Express.js) with JWT
3. **Validation** → Zod schema validation
4. **Authorization** → JWT middleware
5. **Business Logic** → Service layer
6. **Database** → Drizzle ORM → PostgreSQL
7. **Audit Log** → Mutation tracking
8. **Real-time** → WebSocket broadcast
9. **Response** → JSON to frontend

### Authentication Flow

```
1. User → POST /api/auth/signin { email, password }
2. Backend validates credentials (bcrypt)
3. Backend signs JWT (7-day expiry)
4. Frontend stores token in memory
5. All requests include: Authorization: Bearer <token>
6. Backend verifies JWT on each request
```

## 📁 Project Structure

```
CodeVierOpsHub/
├── app/                    # Next.js App Router pages (23 routes)
│   ├── page.tsx           # Dashboard
│   ├── projects/          # Project management
│   ├── tasks/             # Task board
│   ├── epics/             # Epic management
│   └── settings/          # Settings pages
├── components/             # React components
│   ├── ui/                # Base UI (shadcn/ui)
│   ├── layout/            # AppShell, Sidebar
│   ├── tasks/             # Task components
│   ├── projects/          # Project dialogs
│   └── quint/             # Quint status widget
├── lib/                   # Frontend utilities
│   ├── api.ts             # API client wrapper
│   ├── auth.ts            # Auth helpers
│   └── useWebSocket.ts    # WebSocket hook
├── backend/
│   ├── src/
│   │   ├── server.ts      # Express app entry
│   │   ├── routes/        # API endpoints (36 files)
│   │   │   ├── auth.ts    # Authentication
│   │   │   ├── projects.ts # Projects CRUD
│   │   │   ├── tasks.ts   # Tasks CRUD
│   │   │   └── ...
│   │   ├── services/      # Business logic
│   │   │   ├── githubService.ts
│   │   │   ├── discordBot.ts
│   │   │   ├── email.ts
│   │   │   └── ...
│   │   ├── middleware/    # Express middleware
│   │   │   ├── auth.ts    # JWT validation
│   │   │   └── audit.ts   # Audit logging
│   │   ├── db/            # Database layer
│   │   │   ├── schema.ts  # Drizzle schema (33 tables)
│   │   │   ├── index.ts   # DB client
│   │   │   └── seed.ts    # Seed data
│   │   └── utils/         # Helpers
│   └── drizzle.config.ts  # Drizzle configuration
├── chrome-extension/       # Meeting recorder extension
├── public/                 # Static assets
├── docker-compose.yml      # PostgreSQL container
└── .env.example            # Environment template
```

## 🔌 API Overview

Complete API documentation: [backend/README.md](./backend/README.md)

### Main Endpoints

| Resource | Method | Endpoint | Description |
|----------|--------|----------|-------------|
| **Auth** | POST | `/api/auth/signin` | Sign in with email/password |
| | GET | `/api/auth/me` | Get current user |
| | POST | `/api/auth/forgot-password` | Request password reset |
| | POST | `/api/auth/reset-password` | Reset password with token |
| **Projects** | GET | `/api/projects` | List all projects |
| | GET | `/api/projects/:id` | Get single project |
| | POST | `/api/projects` | Create new project |
| | PATCH | `/api/projects/:id` | Update project |
| | DELETE | `/api/projects/:id` | Delete project |
| **Tasks** | GET | `/api/tasks` | List tasks (filterable) |
| | GET | `/api/tasks/:id` | Get task with details |
| | POST | `/api/tasks` | Create new task |
| | PATCH | `/api/tasks/:id` | Update task |
| | DELETE | `/api/tasks/:id` | Delete task |
| **Epics** | GET | `/api/epics` | List epics |
| | POST | `/api/epics` | Create epic |
| | PATCH | `/api/epics/:id` | Update epic |
| **Comments** | POST | `/api/comments` | Add task comment |
| **Time** | POST | `/api/time-entries` | Start time tracking |
| | PATCH | `/api/time-entries/:id` | Stop time tracking |
| **Quint** | GET | `/api/quint/status` | Get Quint status |
| | POST | `/api/quint/chat` | Send message to Quint |
| **Reports** | POST | `/api/reports` | Create bug report |
| **Reviews** | GET | `/api/reviews` | List PR reviews |
| **Audit** | GET | `/api/audit-logs` | Get audit trail |

### Integration Webhooks

| Service | Method | Endpoint | Purpose |
|---------|--------|----------|---------|
| GitHub | POST | `/api/github/webhooks` | PR events, push events |
| Coolify | POST | `/api/webhooks/coolify` | Deployment events |
| Discord | POST | `/api/discord/interactions` | Discord bot commands |
| MoltBot | POST | `/api/webhooks/moltbot` | Team bot events |

### Example: Create Task

```bash
curl -X POST http://localhost:3001/api/tasks \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "project-uuid",
    "title": "Implement user authentication",
    "description": "Add JWT-based authentication",
    "status": "todo",
    "priority": "high",
    "storyPoints": 5
  }'
```

### WebSocket Real-time Updates

```javascript
const ws = new WebSocket('ws://localhost:3001')

ws.onmessage = (event) => {
  const data = JSON.parse(event.data)
  // { type: 'task:updated', data: { id, status, ... } }
}
```

## 🔐 Environment Variables

### Frontend (.env.local)

Copy `.env.example` to `.env.local`:

```env
# Backend API URL
NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3001
```

### Backend (.env)

Copy `backend/.env.example` to `backend/.env`:

#### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgres://postgres:password@localhost:5432/codevier_ops_hub` |
| `JWT_SECRET` | Secret for JWT signing (generate random string) | `your-secret-key-min-32-chars` |
| `PORT` | Backend server port | `3001` |
| `BACKEND_URL` | Backend public URL | `http://localhost:3001` |

#### GitHub Integration (Required for full functionality)

| Variable | Description | How to Get |
|----------|-------------|------------|
| `GITHUB_ORG_TOKEN` | Personal access token | [GitHub Settings → Developer settings → Personal access tokens](https://github.com/settings/tokens) |
| `GITHUB_WEBHOOK_SECRET` | Webhook signature secret | Generate random string |
| `GITHUB_ORG` | GitHub organization name | `CodeVier` |

**Required token scopes:** `repo`, `read:org`, `admin:repo_hook`

#### Optional Integrations

**Coolify (Infrastructure management):**
```env
COOLIFY_API_URL=https://coolify.codevier.com/api/v1
COOLIFY_API_TOKEN=your-token
COOLIFY_SERVER_ID=server-id
COOLIFY_GITHUB_APP_UUID=github-app-uuid
COOLIFY_SERVER_IP=server-ip
```

**Cloudflare (DNS management):**
```env
CLOUDFLARE_API_TOKEN=your-token
CLOUDFLARE_ZONE_ID=zone-id
```

**Quint (AI agent webhooks):**
```env
QUINT_WEBHOOK_URL=http://localhost:41937/hooks/agent
QUINT_WEBHOOK_TOKEN=webhook-token
```

**MoltBot (Team bot integration):**
```env
MOLTBOT_GATEWAY_URL=ws://localhost:18789
MOLTBOT_WEBHOOK_SECRET=webhook-secret
```

**MinIO (S3-compatible storage for meetings):**
```env
MINIO_ENDPOINT=https://storage.codevier.com
MINIO_ACCESS_KEY=access-key
MINIO_SECRET_KEY=secret-key
MINIO_BUCKET=meetings
```

**Discord Bot (Optional):**
```env
DISCORD_BOT_TOKEN=bot-token
DISCORD_GUILD_ID=guild-id
DISCORD_CHANNEL_ID=channel-id
```

**Telegram Bot (For Quint DMs):**
```env
QUINT_TELEGRAM_BOT_TOKEN=bot-token
```

**Email (Resend):**
```env
RESEND_API_KEY=re_...
```

See `backend/.env.example` for complete list with descriptions.

## 🧪 Development

### Scripts

**Frontend:**
```bash
npm run dev          # Start dev server (port 8080)
npm run build        # Production build
npm run start        # Start production server
npm run lint         # Run ESLint
```

**Backend:**
```bash
cd backend
npm run dev          # Start dev server with watch mode
npm run build        # TypeScript compile to dist/
npm run start        # Start production server
```

**Database:**
```bash
cd backend
npm run db:push      # Push schema changes (dev only)
npm run db:generate  # Generate migration files
npm run db:migrate   # Apply migrations (production)
npm run db:studio    # Open Drizzle Studio (GUI)
npm run db:seed      # Seed test data
```

**Combined:**
```bash
npm run dev:all      # Run frontend + backend concurrently
npm run docker:up    # Start PostgreSQL
npm run docker:down  # Stop PostgreSQL
npm run setup        # Full setup: docker + db:push + seed
```

### Type Checking

```bash
# Frontend
npx tsc --noEmit

# Backend
cd backend && npx tsc --noEmit

# Both must pass with 0 errors
```

### Database Management

**View database:**
```bash
cd backend && npm run db:studio
# Opens GUI at https://local.drizzle.studio
```

**Reset database:**
```bash
docker compose down -v  # Delete volumes
docker compose up -d    # Restart
cd backend
npm run db:push         # Recreate schema
npm run db:seed         # Reseed data
```

**Add new table:**
1. Edit `backend/src/db/schema.ts`
2. Run `npm run db:push` (dev) or `npm run db:generate` + `npm run db:migrate` (prod)

### Testing API Endpoints

**Get auth token:**
```bash
curl -X POST http://localhost:3001/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@codevier.com","password":"password"}' \
  | jq -r '.token'
```

**Use token in requests:**
```bash
TOKEN="your-token-here"

curl http://localhost:3001/api/projects \
  -H "Authorization: Bearer $TOKEN"
```

### Troubleshooting

**Port already in use:**
```bash
# Find process using port
lsof -i :8080  # Frontend
lsof -i :3001  # Backend

# Kill process
kill -9 <PID>
```

**Database connection failed:**
```bash
# Check if PostgreSQL is running
docker compose ps

# View logs
docker compose logs postgres

# Restart
docker compose restart postgres
```

**TypeScript errors:**
```bash
# Clean and rebuild
rm -rf .next/ backend/dist/
npm run build
cd backend && npm run build
```

**Module not found:**
```bash
# Reinstall dependencies
rm -rf node_modules backend/node_modules
npm install
cd backend && npm install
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
