# CodeVier Development Standards

> De gezamenlijke way-of-working voor alle CodeVier projecten.
> Dit document is de bron van waarheid voor developers én AI agents.

---

## 1. Tech Stack (Standaard)

Elk nieuw project start met dezelfde basis tenzij er een goede reden is om af te wijken.

| Laag | Technologie | Waarom |
|------|------------|--------|
| **Frontend** | Next.js 15 (App Router) | SSR, file-based routing, React Server Components |
| **Styling** | Tailwind CSS + shadcn/ui | Utility-first, consistente UI components |
| **Backend** | Express.js | Lichtgewicht, flexibel, goed begrepen door AI agents |
| **Taal** | TypeScript (strict) | Type safety, betere DX, minder runtime bugs |
| **Database** | PostgreSQL | Betrouwbaar, extensible (pgvector voor AI) |
| **ORM** | Drizzle | Type-safe, lightweight, goede DX |
| **Validatie** | Zod | Runtime validation, type inference |
| **Hosting** | Coolify (self-hosted, Hetzner) | Controle, kosten, geen vendor lock-in |
| **DNS** | Cloudflare | Snelle DNS, DDoS protection |
| **Repo** | GitHub (CodeVier org) | Standaard, goede AI agent integratie |

---

## 2. DTAP Strategy

### Environments

| Environment | Doel | Branch | URL Patroon | Database |
|-------------|------|--------|-------------|----------|
| **Development** | Lokaal ontwikkelen | feature branches | `localhost:*` | Lokale Docker PG |
| **Staging** | Testen voor productie | `develop` | `staging-{project}.codevier.com` | Aparte staging DB |
| **Production** | Live | `main` | `{project}.codevier.com` | Production DB |

> **Geen aparte Test/Acceptance** — voor een team van 3-4 is D-S-P voldoende.
> Staging IS de test/acceptance omgeving.

### Environment Variables

```
# Naamgeving conventie
{PROJECT}_{CATEGORY}_{NAME}

# Voorbeelden
DATABASE_URL=postgres://...
NEXT_PUBLIC_BACKEND_API_URL=https://api-{project}.codevier.com
GITHUB_APP_ID=...
```

**Regels:**
- Secrets NOOIT in code, altijd via env vars of Coolify secrets
- `NEXT_PUBLIC_` prefix alleen voor variabelen die in de browser mogen
- `.env.example` in elke repo met alle variabelen (zonder waarden)
- `.env` staat in `.gitignore`

---

## 3. Git Strategy

### Branching Model: GitHub Flow (simplified)

```
main (productie, altijd deployable)
 └── feature/CV-123-beschrijving
 └── fix/CV-456-bugfix
 └── chore/update-dependencies
```

**Geen `develop` branch tenzij staging nodig is.** Voor projecten met staging:

```
main (productie)
 └── develop (staging, auto-deploy)
      └── feature/CV-123-beschrijving
```

### Branch Naming

```
{type}/{ticket-id}-{korte-beschrijving}

Types:
  feature/  — Nieuwe functionaliteit
  fix/      — Bugfix
  chore/    — Maintenance, dependencies, tooling
  refactor/ — Code verbetering zonder functiewijziging
  docs/     — Documentatie
```

### Commit Messages

[Conventional Commits](https://www.conventionalcommits.org/) — verplicht.

```
{type}({scope}): {beschrijving}

Types: feat, fix, chore, refactor, docs, test, ci, style
Scope: optioneel, bijv. auth, api, ui, db

Voorbeelden:
  feat(auth): add JWT-based login flow
  fix(api): handle null response from GitHub webhook
  chore: update dependencies to latest
  refactor(db): migrate from raw SQL to Drizzle queries
```

### Pull Requests

- **Altijd via PR**, nooit direct op `main` pushen
- PR template met checklist (zie hieronder)
- Minimaal 1 review (of AI review als geen mens beschikbaar)
- Squash merge naar main (clean history)

### PR Checklist Template

```markdown
## Changes
- [ ] Beschrijving van wat er veranderd is

## Checklist
- [ ] TypeScript compileert zonder errors
- [ ] Linting passed
- [ ] Nieuwe endpoints hebben Zod validation
- [ ] API wijzigingen gedocumenteerd in CLAUDE.md
- [ ] Geen secrets in code
- [ ] Database migratie toegevoegd (indien schema wijziging)
- [ ] Getest op staging (indien beschikbaar)
```

---

## 4. TypeScript Standards

### Configuratie

```jsonc
// tsconfig.json — baseline voor alle projecten
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  }
}
```

### Regels

- **`strict: true` is verplicht** — geen uitzonderingen
- **Geen `any`** — gebruik `unknown` + type guards als type onbekend is
- **Geen `@ts-ignore`** — gebruik `@ts-expect-error` met reden als het echt moet
- **Geen `as` type assertions** tenzij je 100% zeker bent (en documenteer waarom)
- **Interfaces voor objecten, types voor unions/intersections**
- **Zod schemas voor runtime validation** — niet alleen TypeScript types vertrouwen

```typescript
// ❌ Slecht
const data = response.json() as any;
const name = data.user.name;

// ✅ Goed
const UserSchema = z.object({
  user: z.object({
    name: z.string(),
  }),
});
const data = UserSchema.parse(await response.json());
const name = data.user.name;
```

---

## 5. Linting & Formatting

### Tools

| Tool | Doel |
|------|------|
| **ESLint** | Code quality rules |
| **Prettier** | Code formatting (consistent style) |
| **lint-staged** | Alleen gewijzigde bestanden linten |
| **husky** | Git hooks (pre-commit) |

### ESLint Config (Basis)

```javascript
// eslint.config.mjs
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    rules: {
      // Geen unused variables (underscore prefix OK voor intentional ignores)
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      }],
      // Geen explicit any
      '@typescript-eslint/no-explicit-any': 'error',
      // Geen console.log in productie (warn OK)
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      // Geen floating promises
      '@typescript-eslint/no-floating-promises': 'error',
    },
  }
);
```

### Prettier Config

```json
{
  "semi": false,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2
}
```

### Pre-commit Hook

```json
// package.json
{
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"],
    "*.{json,md,yml}": ["prettier --write"]
  }
}
```

---

## 6. Frontend / Backend Scheiding

### Architectuur Principe

```
┌─────────────────┐     HTTP/JSON     ┌─────────────────┐
│    Frontend      │ ◄──────────────► │     Backend      │
│  (Next.js)       │                   │   (Express)      │
│                  │                   │                  │
│  • UI rendering  │                   │  • Business logic│
│  • Client state  │                   │  • Database ops  │
│  • Form handling │                   │  • Auth/authz    │
│  • Route guards  │                   │  • Validatie     │
│                  │                   │  • External APIs │
└─────────────────┘                   └─────────────────┘
```

### Wat hoort WAAR

| Frontend | Backend |
|----------|---------|
| UI componenten | Database queries |
| Client-side state (Zustand) | Business logica |
| Form validation (UX, snelle feedback) | Server-side validation (bron van waarheid) |
| Routing / navigation | Authentication & authorization |
| Optimistic updates | Rate limiting |
| Caching (React Query) | External API calls |
| Error boundaries | Logging / monitoring |

### Wat NOOIT in de frontend

- ❌ Database connecties
- ❌ Secret keys / tokens
- ❌ Business logic die security-gevoelig is
- ❌ Direct external API calls met API keys
- ❌ Data transformaties die bij de server horen

### Monorepo Structuur

```
project/
├── app/                  # Next.js frontend (pages, components)
├── components/           # Shared React components
├── lib/                  # Frontend utilities
├── hooks/                # React hooks
├── backend/
│   ├── src/
│   │   ├── server.ts     # Express entry point
│   │   ├── routes/       # API route handlers
│   │   ├── services/     # Business logic (GEEN route logic hier)
│   │   ├── middleware/   # Auth, validation, error handling
│   │   ├── db/           # Schema, migrations, seed
│   │   └── utils/        # Backend utilities
│   └── drizzle.config.ts
├── shared/               # Types/schemas gedeeld tussen FE en BE
│   └── types.ts
├── CLAUDE.md             # Project-specifieke AI agent instructies
└── package.json
```

---

## 7. RESTful API Conventions

### URL Structuur

```
/api/{resource}              GET    — Lijst ophalen
/api/{resource}              POST   — Nieuw item aanmaken
/api/{resource}/:id          GET    — Enkel item ophalen
/api/{resource}/:id          PATCH  — Item updaten (partial)
/api/{resource}/:id          DELETE — Item verwijderen

/api/{resource}/:id/{sub}    GET    — Sub-resource lijst
```

### Naamgeving

- **Plural nouns**: `/api/projects`, niet `/api/project`
- **Kebab-case**: `/api/business-units`, niet `/api/businessUnits`
- **Geen werkwoorden in URLs**: `/api/projects` + POST, niet `/api/create-project`
- **Uitzondering voor acties**: `/api/projects/:id/archive` (POST) — als CRUD niet past

### Response Format

```typescript
// Succes - Enkel item
{
  "id": "uuid",
  "name": "Project X",
  "createdAt": "2026-01-29T10:00:00Z"
}

// Succes - Lijst
{
  "data": [...],
  "total": 42,
  "page": 1,
  "pageSize": 20
}

// Error
{
  "error": "NOT_FOUND",
  "message": "Project with id 'abc' not found"
}
```

### HTTP Status Codes

| Code | Wanneer |
|------|---------|
| `200` | Succes (GET, PATCH) |
| `201` | Created (POST) |
| `204` | No Content (DELETE) |
| `400` | Validation error (missing/invalid fields) |
| `401` | Niet ingelogd |
| `403` | Geen rechten |
| `404` | Resource niet gevonden |
| `409` | Conflict (duplicate) |
| `500` | Server error (onverwacht) |

### Validatie Patroon

```typescript
// Elke route valideert input met Zod
import { z } from 'zod'

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  businessUnitId: z.string().uuid(),
})

router.post('/', async (req, res) => {
  const result = CreateProjectSchema.safeParse(req.body)
  if (!result.success) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: result.error.issues,
    })
  }
  // ... business logic met result.data
})
```

---

## 8. Database Conventions

### Naamgeving

- **Tabellen**: `snake_case`, plural → `business_units`, `provisioning_jobs`
- **Kolommen**: `snake_case` → `created_at`, `github_repo`
- **Enums**: `snake_case` → `project_status`, `task_priority`
- **Foreign keys**: `{referenced_table_singular}_id` → `project_id`, `user_id`

### Verplichte Kolommen

Elke tabel heeft minimaal:

```sql
id          UUID PRIMARY KEY DEFAULT gen_random_uuid()
created_at  TIMESTAMP NOT NULL DEFAULT now()
updated_at  TIMESTAMP NOT NULL DEFAULT now()
```

### Migraties

- **Drizzle Kit** voor migraties (`drizzle-kit generate` + `drizzle-kit migrate`)
- Migraties staan in version control (`drizzle/` folder)
- **Nooit** handmatig de productie database wijzigen
- Seed data in `src/db/seed.ts`

---

## 9. Authentication & Authorization

### Standaard: JWT-based Simple Auth

```
POST /api/auth/login     → { token, user }
POST /api/auth/register  → { token, user }
GET  /api/auth/me        → { user }
```

- JWT tokens in `Authorization: Bearer {token}` header
- Token expiry: 7 dagen
- Passwords: bcrypt (min 12 rounds)
- Frontend slaat token op in `localStorage`

### Middleware

```typescript
// Elke beschermde route gebruikt auth middleware
router.get('/api/projects', requireAuth, async (req, res) => {
  // req.user is beschikbaar
})
```

---

## 10. Error Handling

### Backend

```typescript
// Centrale error handler in middleware/error-handler.ts
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  // Log naar server
  console.error(`[${req.method}] ${req.path}:`, err.message)

  // Stuur gestructureerde response
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
    })
  }

  // Onverwachte errors: geen details naar client
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  })
})
```

### Frontend

- **React Error Boundaries** voor component crashes
- **Toast notifications** voor user-facing errors (sonner)
- **Console errors** alleen in development

---

## 11. File & Folder Conventions

### Naamgeving

| Type | Convention | Voorbeeld |
|------|-----------|-----------|
| React componenten | PascalCase | `StatCard.tsx` |
| Pages (Next.js) | kebab-case folder | `app/agent-rooms/page.tsx` |
| Utilities | camelCase | `formatDate.ts` |
| Backend routes | kebab-case | `routes/business-units.ts` |
| Types/schemas | PascalCase | `ProjectSchema.ts` |
| Constants | SCREAMING_SNAKE | `MAX_RETRIES` |

### Max File Size

- **500 regels max per bestand** — splits op als het groter wordt
- **1 component per bestand** (React)
- **1 route file per resource** (Express)

---

## 12. AI Agent Instructions (CLAUDE.md Template)

Elk project krijgt een `CLAUDE.md` die AI agents instrueren. Template:

```markdown
# CLAUDE.md

## Project
{Korte beschrijving}

## Tech Stack
{Verwijs naar CodeVier Development Standards}

## Quick Start
{Hoe run je het project lokaal}

## Directory Structure
{Bestanden en hun doel}

## Database Schema
{Tabellen en relaties}

## API Endpoints
{Routes met methods}

## Business Rules
{Project-specifieke regels}

## Development Guidelines
- Follow CodeVier Development Standards
- TypeScript strict mode
- Zod validation on all endpoints
- Keep files under 500 lines
```

---

## 13. Provisioning Checklist (Nieuw Project)

Wanneer CodeVier Ops Hub een nieuw project provisioneert:

- [ ] GitHub repo aangemaakt met standaard bestanden
- [ ] `CLAUDE.md` met project-specifieke info
- [ ] `.eslintrc` / `eslint.config.mjs` met standaard config
- [ ] `.prettierrc` met standaard config
- [ ] `tsconfig.json` met strict mode
- [ ] `.env.example` met alle variabelen
- [ ] `.gitignore` met standaard excludes
- [ ] Husky + lint-staged geconfigureerd
- [ ] Cloudflare DNS records
- [ ] Coolify deployment (frontend + backend + DB)
- [ ] GitHub branch protection op `main`

---

## Changelog

| Datum | Wijziging | Door |
|-------|-----------|------|
| 2026-01-29 | Initiële versie | Ruud + Jarvis |
