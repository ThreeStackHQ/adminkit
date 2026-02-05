/**
 * Guardrails Service — Loads CodeVier coding guidelines for reviews and coding tasks.
 * 
 * Used by:
 * - PR Review Agent (prReviewAgent.ts)
 * - Coding Task Trigger (quintCodingTrigger.ts)
 * - Any other service that needs coding standards
 */

// Guardrails content - CodeVier coding standards
// These are the core rules that MUST be enforced in all code reviews and coding tasks

const GUARDRAILS: Record<string, string> = {
  core: `# CodeVier Core Standards

## Tech Stack (STRICT)
- Frontend: Next.js 14 (App Router), React, TypeScript
- Backend: Express.js, TypeScript, Node.js
- Database: PostgreSQL with Prisma ORM
- Styling: Tailwind CSS, shadcn/ui
- NEVER mix frontend/backend code

## TypeScript (MANDATORY)
- strict: true in tsconfig.json
- NEVER use \`any\` — use \`unknown\` and validate
- Explicit types for all function parameters and returns
- Zero TypeScript errors (tsc --noEmit)
- Zero ESLint errors

## Security First
- Validate ALL user input
- Use parameterized queries (Prisma)
- Never expose secrets in frontend
- Sanitize HTML before dangerouslySetInnerHTML`,

  typescript: `# TypeScript Quality

## Type Safety
- No \`any\` — ever. Use \`unknown\` + type guards
- No \`@ts-ignore\` or \`@ts-expect-error\`
- Explicit return types on all functions
- Use discriminated unions for state

## Naming
- Interfaces: PascalCase with I prefix (IUser) or without (User)
- Types: PascalCase (UserResponse)
- Functions: camelCase, verb-first (getUserById)
- Constants: SCREAMING_SNAKE_CASE

## Imports
- Absolute imports with @/ alias
- Group: external → internal → types → styles
- No circular dependencies`,

  api: `# API Design

## REST Conventions
- GET: read (no body)
- POST: create
- PATCH: partial update
- DELETE: remove
- Use plural nouns: /users, /projects

## Response Format
- Success: { data: T }
- Error: { error: { code, message, details? } }
- Always return appropriate HTTP status codes

## Validation
- Validate ALL inputs with Zod
- Return 400 for validation errors
- Never trust client data`,

  security: `# Security Standards

## Authentication
- Use HTTP-only cookies for tokens
- Implement CSRF protection
- Rate limit auth endpoints

## Data Protection
- Never log sensitive data (passwords, tokens)
- Encrypt PII at rest
- Use parameterized queries ALWAYS

## Secrets
- Never commit secrets
- Use environment variables
- Document in .env.example (without values)`,

  git: `# Git Workflow

## Branch Naming
- feat/CV-T123-description
- fix/CV-T123-description
- chore/description

## Commits
- Conventional commits: feat:, fix:, chore:, docs:
- Reference task ID: feat(auth): add login (CV-T123)

## PRs
- NEVER push directly to main
- Always create feature branch + PR
- Link to OpsHub task`,

  testing: `# Testing Standards

## Coverage
- Unit tests for business logic
- Integration tests for API endpoints
- E2E for critical user flows

## Naming
- describe('ComponentName', () => {})
- it('should do X when Y', () => {})

## Mocking
- Mock external dependencies
- Don't mock what you're testing`,

  'error-handling': `# Error Handling

## Backend
- Use custom error classes
- Catch at controller level
- Log with context (userId, requestId)

## Frontend
- Use error boundaries
- Show user-friendly messages
- Log to monitoring service

## Never
- Swallow errors silently
- Expose stack traces to users
- Use generic catch without logging`
}

/**
 * Get all guardrails as a single formatted string.
 * Use this for PR reviews and coding task prompts.
 */
export function getAllGuardrails(): string {
  const sections: string[] = []
  
  for (const [topic, content] of Object.entries(GUARDRAILS)) {
    sections.push(`\n## ${topic.toUpperCase()}\n${content}`)
  }
  
  return `# CodeVier Coding Guardrails\n\nThese are the mandatory coding standards. Violations should be flagged in reviews.\n${sections.join('\n\n---\n')}`
}

/**
 * Get specific guardrails by topic.
 */
export function getGuardrail(topic: string): string | null {
  return GUARDRAILS[topic] || null
}

/**
 * Get guardrails relevant for a specific task type.
 */
export function getRelevantGuardrails(taskDescription: string): string {
  const lowerDesc = taskDescription.toLowerCase()
  const relevant: string[] = []
  
  // Always include core
  relevant.push(GUARDRAILS.core)
  
  // Add based on keywords
  if (lowerDesc.includes('api') || lowerDesc.includes('endpoint') || lowerDesc.includes('route')) {
    relevant.push(GUARDRAILS.api)
  }
  if (lowerDesc.includes('auth') || lowerDesc.includes('security') || lowerDesc.includes('password')) {
    relevant.push(GUARDRAILS.security)
  }
  if (lowerDesc.includes('test') || lowerDesc.includes('spec')) {
    relevant.push(GUARDRAILS.testing)
  }
  if (lowerDesc.includes('error') || lowerDesc.includes('exception') || lowerDesc.includes('catch')) {
    relevant.push(GUARDRAILS['error-handling'])
  }
  
  // Always include TypeScript for any code task
  if (!relevant.includes(GUARDRAILS.typescript)) {
    relevant.push(GUARDRAILS.typescript)
  }
  
  return relevant.join('\n\n---\n\n')
}

/**
 * Get a compact version for token-limited contexts.
 */
export function getCompactGuardrails(): string {
  return `# CodeVier Standards (Compact)

## MUST CHECK:
- TypeScript strict mode, NO \`any\`
- Zero TS/ESLint errors
- Input validation (Zod)
- No secrets in code
- Feature branch + PR (never push to main)
- Conventional commits with task ID

## API:
- REST conventions (GET read, POST create, etc.)
- Response format: { data } or { error: { code, message } }
- Validate ALL inputs

## Security:
- Parameterized queries only
- Never log passwords/tokens
- HTTP-only cookies for auth`
}

export const TOPICS = Object.keys(GUARDRAILS)
