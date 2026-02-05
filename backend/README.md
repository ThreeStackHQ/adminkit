# CodeVier Operations Hub - Backend API

Express.js TypeScript backend for CodeVier Operations Hub.

## 🏗️ Architecture

```
backend/
├── src/
│   ├── server.ts              # Express app entry point
│   ├── routes/                # API endpoints (36 files)
│   │   ├── auth.ts           # Authentication
│   │   ├── projects.ts       # Project management
│   │   ├── tasks.ts          # Task CRUD
│   │   └── ...
│   ├── middleware/
│   │   ├── auth.ts           # JWT authentication
│   │   ├── audit.ts          # Mutation logging
│   │   └── quint-auth.ts     # Quint API key validation
│   ├── services/             # Business logic
│   │   ├── githubService.ts  # GitHub API integration
│   │   ├── discordBot.ts     # Discord bot
│   │   ├── email.ts          # Email via Resend
│   │   └── ...
│   ├── db/
│   │   ├── schema.ts         # Drizzle ORM schema (33 tables)
│   │   ├── index.ts          # DB client
│   │   └── seed.ts           # Seed data
│   └── utils/                # Helpers
└── dist/                     # Build output
```

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env
# Edit .env with your values

# Start PostgreSQL (Docker)
docker compose up -d

# Push database schema
npm run db:push

# Seed database with test data
npm run db:seed

# Start development server
npm run dev
```

The API runs on `http://localhost:3001`.

## 📦 Tech Stack

| Technology | Purpose |
|------------|---------|
| **Express.js** | Web framework |
| **TypeScript** | Type safety |
| **Drizzle ORM** | Type-safe SQL queries |
| **PostgreSQL** | Database |
| **Zod** | Input validation |
| **JWT** | Authentication |
| **bcryptjs** | Password hashing |
| **WebSocket (ws)** | Real-time updates |

## 🔐 Authentication

### JWT Authentication

All protected endpoints require a JWT in the `Authorization` header:

```http
Authorization: Bearer <token>
```

### Sign In

```http
POST /api/auth/signin
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password"
}
```

**Response:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "User Name"
  }
}
```

### Get Current User

```http
GET /api/auth/me
Authorization: Bearer <token>
```

**Response:**
```json
{
  "id": "uuid",
  "email": "user@example.com",
  "name": "User Name"
}
```

### Password Reset Flow

1. **Request Reset**
```http
POST /api/auth/forgot-password
Content-Type: application/json

{
  "email": "user@example.com"
}
```

2. **Reset Password**
```http
POST /api/auth/reset-password
Content-Type: application/json

{
  "token": "reset-token-from-email",
  "password": "newpassword123"
}
```

## 📚 API Endpoints

### Projects

#### List Projects

```http
GET /api/projects
Authorization: Bearer <token>

Query Parameters:
  - businessUnit: "codevier" | "servematiq" | "solvematiq"
  - status: "draft" | "provisioning" | "active" | "archived"
  - search: string
```

**Response:**
```json
[
  {
    "id": "uuid",
    "name": "Project Name",
    "slug": "project-name",
    "description": "Project description",
    "status": "active",
    "businessUnit": "codevier",
    "githubRepo": "repo-name",
    "githubOwner": "CodeVier",
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
]
```

#### Get Project

```http
GET /api/projects/:id
Authorization: Bearer <token>
```

**Response:** Project object with `epics` and `tasks` included.

#### Create Project

```http
POST /api/projects
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "New Project",
  "slug": "new-project",  // Optional, auto-generated from name
  "description": "Project description",
  "businessUnit": "codevier",
  "status": "draft",
  "supportEnabled": false
}
```

#### Update Project

```http
PATCH /api/projects/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Updated Name",
  "status": "active"
}
```

#### Delete Project

```http
DELETE /api/projects/:id
Authorization: Bearer <token>
```

### Tasks

#### List Tasks

```http
GET /api/tasks
Authorization: Bearer <token>

Query Parameters:
  - projectId: uuid
  - epicId: uuid
  - status: "backlog" | "todo" | "in_progress" | "review" | "done" | "cancelled"
  - search: string
```

#### Get Task

```http
GET /api/tasks/:id
Authorization: Bearer <token>
```

**Response includes:**
- Task details
- Assignees
- Comments
- Time entries
- Project & epic info

#### Create Task

```http
POST /api/tasks
Authorization: Bearer <token>
Content-Type: application/json

{
  "projectId": "uuid",
  "epicId": "uuid",  // Optional
  "title": "Task Title",
  "description": "Task description",
  "status": "todo",
  "priority": "medium",
  "storyPoints": 3,
  "isCodeTask": true
}
```

**Task Status Flow:**
```
backlog → todo → in_progress → review → done
                              ↘ cancelled
```

#### Update Task

```http
PATCH /api/tasks/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "in_progress",
  "assigneeId": "user-uuid"
}
```

#### Add Comment

```http
POST /api/comments
Authorization: Bearer <token>
Content-Type: application/json

{
  "taskId": "uuid",
  "content": "Comment text"
}
```

### Time Tracking

#### Start Time Entry

```http
POST /api/time-entries
Authorization: Bearer <token>
Content-Type: application/json

{
  "taskId": "uuid",
  "startedAt": "2024-01-01T10:00:00Z"
}
```

#### Stop Time Entry

```http
PATCH /api/time-entries/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "endedAt": "2024-01-01T12:00:00Z",
  "description": "What was done"
}
```

### Epics

#### List Epics

```http
GET /api/epics?projectId=uuid
Authorization: Bearer <token>
```

#### Create Epic

```http
POST /api/epics
Authorization: Bearer <token>
Content-Type: application/json

{
  "projectId": "uuid",
  "title": "Epic Title",
  "description": "Epic description",
  "status": "planned"
}
```

**Epic Status:** `planned`, `in_progress`, `completed`, `cancelled`

### Quint Integration

#### Get Quint Status

```http
GET /api/quint/status
```

**Response:**
```json
{
  "status": "online" | "offline" | "busy",
  "currentSession": {
    "id": "session-id",
    "project": "project-name",
    "task": "task-title"
  }
}
```

#### Send Message to Quint

```http
POST /api/quint/chat
Authorization: Bearer <token>
Content-Type: application/json

{
  "message": "Can you help with this task?",
  "context": {
    "taskId": "uuid",
    "projectId": "uuid"
  }
}
```

### GitHub Integration

#### List Branches

```http
GET /api/github/repos/:owner/:repo/branches
Authorization: Bearer <token>
```

#### Get PR Details

```http
GET /api/github/repos/:owner/:repo/pulls/:number
Authorization: Bearer <token>
```

#### GitHub Webhooks

```http
POST /api/github/webhooks
X-Hub-Signature-256: sha256=...
```

Handles: `push`, `pull_request`, `pull_request_review`, `issues`

### Reports

#### Create Bug Report

```http
POST /api/reports
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Bug title",
  "description": "Bug description",
  "severity": "high",
  "projectId": "uuid",
  "reporterName": "User Name",
  "reporterEmail": "user@example.com"
}
```

### Audit Logs

#### Get Audit Logs

```http
GET /api/audit-logs
Authorization: Bearer <token>

Query Parameters:
  - entityType: "project" | "task" | "epic"
  - entityId: uuid
  - action: "create" | "update" | "delete"
  - userId: uuid
  - limit: number (default: 100)
```

**Response:**
```json
[
  {
    "id": "uuid",
    "entityType": "task",
    "entityId": "task-uuid",
    "action": "update",
    "userId": "user-uuid",
    "userName": "User Name",
    "changes": {
      "status": { "old": "todo", "new": "in_progress" }
    },
    "timestamp": "2024-01-01T10:00:00Z"
  }
]
```

## 🔌 WebSocket API

Real-time updates via WebSocket.

### Connect

```javascript
const ws = new WebSocket('ws://localhost:3001')

ws.onopen = () => {
  // Subscribe to updates
  ws.send(JSON.stringify({
    type: 'subscribe',
    channel: 'tasks'
  }))
}

ws.onmessage = (event) => {
  const data = JSON.parse(event.data)
  console.log('Update:', data)
}
```

### Events

- `task:created` - New task created
- `task:updated` - Task updated
- `task:deleted` - Task deleted
- `quint:status` - Quint status changed
- `deploy:status` - Deployment status update

## 🔐 Environment Variables

### Required

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgres://user:pass@localhost:5432/dbname` |
| `JWT_SECRET` | Secret for JWT signing | `your-secret-key` |
| `PORT` | Server port | `3001` |

### GitHub Integration

| Variable | Description | Required |
|----------|-------------|----------|
| `GITHUB_ORG_TOKEN` | GitHub personal access token | Yes |
| `GITHUB_WEBHOOK_SECRET` | Webhook signature secret | Yes |
| `GITHUB_ORG` | GitHub organization name | Yes |

**Required scopes:** `repo`, `read:org`, `admin:repo_hook`

### Discord Bot

| Variable | Description | Required |
|----------|-------------|----------|
| `DISCORD_BOT_TOKEN` | Discord bot token | Optional |
| `DISCORD_GUILD_ID` | Discord server ID | Optional |
| `DISCORD_CHANNEL_ID` | Notification channel ID | Optional |

### Coolify (Infrastructure)

| Variable | Description | Required |
|----------|-------------|----------|
| `COOLIFY_API_URL` | Coolify API endpoint | Optional |
| `COOLIFY_API_TOKEN` | API token | Optional |
| `COOLIFY_SERVER_ID` | Server ID | Optional |

### Email (Resend)

| Variable | Description | Required |
|----------|-------------|----------|
| `RESEND_API_KEY` | Resend API key | Optional |

### MinIO (S3-compatible storage)

| Variable | Description | Required |
|----------|-------------|----------|
| `MINIO_ENDPOINT` | MinIO endpoint URL | Optional |
| `MINIO_ACCESS_KEY` | Access key | Optional |
| `MINIO_SECRET_KEY` | Secret key | Optional |
| `MINIO_BUCKET` | Bucket name | Optional |

## 🗄️ Database

### Schema Overview

**33 tables:**

| Table | Purpose |
|-------|---------|
| `users` | User accounts |
| `projects` | Projects |
| `epics` | Epic milestones |
| `tasks` | Tasks |
| `comments` | Task comments |
| `time_entries` | Time tracking |
| `audit_logs` | Change history |
| `quint_api_keys` | Quint API keys |
| `reports` | Bug reports |
| `reviews` | PR reviews |
| `branches` | Git branches |
| `releases` | Release versions |
| `meetings` | Meeting recordings |
| + 20 more... |

### Migrations

```bash
# Generate migration
npm run db:generate

# Apply migration
npm run db:migrate

# Push schema (dev only)
npm run db:push

# Open Drizzle Studio
npm run db:studio
```

### Seed Data

```bash
npm run db:seed
```

Seeds:
- Default user (`admin@codevier.com` / `password`)
- 3 business units
- 5 sample projects
- Sample tasks and epics

## 🧪 Development

### Type Checking

```bash
npm run build
# or
npx tsc --noEmit
```

### Testing Endpoints

```bash
# Health check
curl http://localhost:3001/health

# Sign in
curl -X POST http://localhost:3001/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@codevier.com","password":"password"}'

# Get projects (with token)
curl http://localhost:3001/api/projects \
  -H "Authorization: Bearer <token>"
```

## 🔒 Security

### Input Validation

All endpoints use **Zod** for input validation:

```typescript
const schema = z.object({
  email: z.string().email().max(255),
  name: z.string().min(2).max(100),
})

const result = schema.safeParse(req.body)
if (!result.success) {
  return res.status(400).json({ error: 'Invalid input' })
}
```

### SQL Injection Protection

**Safe (Drizzle parameterized queries):**
```typescript
// ✅ Automatically parameterized
await db.query.users.findFirst({
  where: eq(users.email, userInput)
})
```

**Unsafe (NEVER use):**
```typescript
// ❌ NEVER - SQL injection risk
await db.execute(sql`SELECT * FROM users WHERE email = '${userInput}'`)
```

### Password Security

- Passwords hashed with **bcryptjs** (cost factor 10)
- Never stored in plaintext
- Password reset tokens expire after 1 hour

### Authentication

- JWT tokens expire after **7 days**
- Tokens include: `{ id, email, name }`
- Use `requireAuth` middleware for protected routes

### Rate Limiting

**TODO:** Implement rate limiting on:
- `/api/auth/signin` - 5 attempts per 15 minutes
- `/api/auth/forgot-password` - 3 attempts per hour

## 📊 Monitoring

### Health Check

```http
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T10:00:00Z",
  "version": "0.1.0"
}
```

### Logs

All requests logged to console:
```
🚀 CodeVier Ops Hub backend running on http://localhost:3001
📊 Health check: http://localhost:3001/health
```

## 🐛 Troubleshooting

### Database Connection Failed

```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Solution:**
```bash
# Start PostgreSQL
docker compose up -d

# Check if running
docker compose ps
```

### JWT Secret Missing

```
Error: JWT_SECRET not configured
```

**Solution:**
```bash
# Set in .env
JWT_SECRET=your-secret-key-here
```

### TypeScript Errors

```bash
# Clean build
rm -rf dist/
npm run build
```

## 📝 API Response Format

### Success Response

```json
{
  "status": "success",
  "data": { /* resource */ }
}
```

### Error Response

```json
{
  "error": "Human-readable error message"
}
```

### Validation Error

```json
{
  "error": "Validation failed",
  "details": [
    {
      "field": "email",
      "message": "Invalid email format"
    }
  ]
}
```

## 🔗 Related Documentation

- [Root README](../README.md) - Project overview
- [Audit Log README](./AUDIT_LOG_README.md) - Audit logging details
- [Frontend API Client](../lib/api.ts) - Frontend integration

---

Built with ❤️ by CodeVier
