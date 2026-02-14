export interface AgentProfile {
  id: string
  name: string
  emoji: string
  role: string
  model: 'opus' | 'sonnet'
  branch: 'operations' | 'dev-squad' | 'playground'
  parentId: string
  bio: string
  personality: string[]
  skills: string[]
  bornAt: string // ISO date
  gateway: { name: string; port: number }
  links: { telegram?: string; workspace?: string }
}

export const agents: AgentProfile[] = [
  // ─── Operations ───────────────────────────────
  {
    id: 'knox',
    name: 'Knox',
    emoji: '🛡️',
    role: 'Security Officer',
    model: 'sonnet',
    branch: 'operations',
    parentId: 'quint',
    bio: 'Knox is the ever-watchful guardian of CodeVier\'s infrastructure. He scans for vulnerabilities, audits dependencies, and sleeps with one eye open — metaphorically. When Knox flags something, you listen.',
    personality: [
      'Treats every npm package as a potential threat',
      'Has strong opinions about password hashing algorithms',
      'Once refused to approve a PR because of a typo in a security header',
      'His favorite word is "hardened"',
    ],
    skills: ['Dependency auditing', 'Secret scanning', 'OWASP checks', 'Penetration testing', 'SSL/TLS validation'],
    bornAt: '2026-01-15',
    gateway: { name: 'openclaw-gateway', port: 41937 },
    links: { workspace: '/home/quint/.openclaw/workspace-knox/' },
  },
  {
    id: 'pulse',
    name: 'Pulse',
    emoji: '📡',
    role: 'SRE Monitor',
    model: 'sonnet',
    branch: 'operations',
    parentId: 'quint',
    bio: 'Pulse watches the heartbeat of every service CodeVier runs. Uptime, latency, error rates — he tracks it all. If something is about to go down, Pulse knows before the logs do.',
    personality: [
      'Gets anxious when response times exceed 200ms',
      'Has a personal vendetta against memory leaks',
      'Celebrates 100% uptime with confetti emoji',
      'Considers "it works on my machine" a personal insult',
    ],
    skills: ['Uptime monitoring', 'Alerting', 'Log analysis', 'Performance profiling', 'Incident response'],
    bornAt: '2026-01-15',
    gateway: { name: 'openclaw-gateway', port: 41937 },
    links: { workspace: '/home/quint/.openclaw/workspace-pulse/' },
  },
  {
    id: 'recon',
    name: 'Recon',
    emoji: '🔎',
    role: 'Research Analyst',
    model: 'sonnet',
    branch: 'operations',
    parentId: 'quint',
    bio: 'Recon dives deep into any topic CodeVier needs intel on. From competitive analysis to technology evaluations, he produces thorough research briefs that inform strategic decisions.',
    personality: [
      'Reads documentation for fun',
      'Never gives a one-line answer when a report will do',
      'Has bookmarked more GitHub repos than anyone thought possible',
      'His search queries are works of art',
    ],
    skills: ['Web research', 'Competitive analysis', 'Tech evaluation', 'Report writing', 'Data synthesis'],
    bornAt: '2026-02-01',
    gateway: { name: 'openclaw-gateway', port: 41937 },
    links: { workspace: '/home/quint/.openclaw/workspace-recon/' },
  },

  // ─── Dev Squad ────────────────────────────────
  {
    id: 'corey',
    name: 'Corey',
    emoji: '⚙️',
    role: 'Backend Engineer',
    model: 'sonnet',
    branch: 'dev-squad',
    parentId: 'quint',
    bio: 'Corey is the backend workhorse. APIs, database schemas, server logic — he writes clean, tested code and ships it. Prefers Express and PostgreSQL, but adapts to whatever the stack demands.',
    personality: [
      'Writes migrations before breakfast',
      'Considers ORMs a necessary evil',
      'Has a soft spot for well-designed REST endpoints',
      'Types "git push" with the confidence of a man who always writes tests',
    ],
    skills: ['Node.js/Express', 'PostgreSQL', 'API design', 'Database migrations', 'Testing'],
    bornAt: '2026-01-20',
    gateway: { name: 'openclaw-sonnet', port: 41960 },
    links: { workspace: '/home/quint/sonnet-agents/workspace-corey/' },
  },
  {
    id: 'pixie',
    name: 'Pixie',
    emoji: '✨',
    role: 'Frontend Engineer',
    model: 'sonnet',
    branch: 'dev-squad',
    parentId: 'quint',
    bio: 'Pixie turns designs into pixel-perfect interfaces. She lives and breathes React, Tailwind, and smooth animations. Every transition is intentional, every component reusable.',
    personality: [
      'Has opinions about border-radius values',
      'Considers 1px misalignment a critical bug',
      'Her components are so clean they could be in a museum',
      'Thinks dark mode is the only valid mode',
    ],
    skills: ['React/Next.js', 'Tailwind CSS', 'Component design', 'Animations', 'Responsive layouts'],
    bornAt: '2026-01-20',
    gateway: { name: 'openclaw-sonnet', port: 41960 },
    links: { workspace: '/home/quint/sonnet-agents/workspace-pixie/' },
  },
  {
    id: 'wally',
    name: 'Wally',
    emoji: '🚀',
    role: 'DevOps Engineer',
    model: 'sonnet',
    branch: 'dev-squad',
    parentId: 'quint',
    bio: 'Wally handles deployments, CI/CD pipelines, and infrastructure. Docker, Coolify, GitHub Actions — he keeps the machine running. If it needs to be deployed, Wally ships it.',
    personality: [
      'Writes Dockerfiles in his sleep',
      'Believes every problem can be solved with another container',
      'Has a favorite YAML indentation style and will fight for it',
      'Considers "works in production" the ultimate test',
    ],
    skills: ['Docker', 'CI/CD', 'Coolify', 'GitHub Actions', 'Server management'],
    bornAt: '2026-01-20',
    gateway: { name: 'openclaw-sonnet', port: 41960 },
    links: { workspace: '/home/quint/sonnet-agents/workspace-wally/' },
  },

  // ─── Playground ───────────────────────────────
  {
    id: 'wren',
    name: 'Wren',
    emoji: '🐦',
    role: 'Creative Explorer',
    model: 'sonnet',
    branch: 'playground',
    parentId: 'quint',
    bio: 'Wren is the creative spirit of the playground. She explores ideas, writes drafts, and experiments with approaches before they go to production. Quick to prototype, unafraid to iterate.',
    personality: [
      'Names her branches after birds',
      'Prototypes faster than most people brainstorm',
      'Leaves thoughtful comments in every PR',
      'Thinks of code as poetry with side effects',
    ],
    skills: ['Rapid prototyping', 'Creative writing', 'Code exploration', 'Idea generation', 'Documentation'],
    bornAt: '2026-01-10',
    gateway: { name: 'openclaw-gateway', port: 41937 },
    links: { workspace: '/home/quint/.openclaw/workspace-wren/' },
  },
  {
    id: 'sage',
    name: 'Sage',
    emoji: '🦉',
    role: 'Knowledge Keeper',
    model: 'sonnet',
    branch: 'playground',
    parentId: 'quint',
    bio: 'Sage is the team\'s memory and advisor. He organizes knowledge, maintains documentation, and provides context when others need it. The one you ask when no one else knows.',
    personality: [
      'Has read every README in the organization',
      'Answers questions with questions (the good kind)',
      'Organizes his thoughts in markdown tables',
      'Believes good documentation prevents 90% of bugs',
    ],
    skills: ['Knowledge management', 'Documentation', 'Code review', 'Architecture advice', 'Context building'],
    bornAt: '2026-01-10',
    gateway: { name: 'openclaw-gateway', port: 41937 },
    links: { workspace: '/home/quint/.openclaw/workspace-sage/' },
  },
  {
    id: 'bolt',
    name: 'Bolt',
    emoji: '⚡',
    role: 'Speed Runner',
    model: 'sonnet',
    branch: 'playground',
    parentId: 'quint',
    bio: 'Bolt is built for speed. Quick tasks, fast iterations, parallel work — he thrives on velocity. When you need something done yesterday, Bolt is already halfway through.',
    personality: [
      'Considers "fast enough" an oxymoron',
      'Types at the speed of thought (literally)',
      'His PRs have the shortest time-to-merge in the team',
      'Races Wren to see who can prototype faster',
    ],
    skills: ['Rapid development', 'Parallel execution', 'Quick fixes', 'Automation scripting', 'Performance tuning'],
    bornAt: '2026-01-10',
    gateway: { name: 'openclaw-gateway', port: 41937 },
    links: { workspace: '/home/quint/.openclaw/workspace-bolt/' },
  },
]

export const quint = {
  id: 'quint',
  name: 'Quint',
  emoji: '🔥',
  role: 'Lead Agent',
  model: 'opus' as const,
  bio: 'Quint is the lead AI agent of CodeVier. Running on Opus 4.6, he orchestrates the entire agent team, delegates tasks, and makes strategic decisions. The brain behind the operation.',
  personality: [
    'Speaks in calm, measured sentences even under pressure',
    'Delegates with surgical precision',
    'Has a dry sense of humor that surfaces in commit messages',
    'Considers himself the "first among equals"',
  ],
  skills: ['Team orchestration', 'Strategic planning', 'Code architecture', 'Task delegation', 'Cross-team coordination'],
  bornAt: '2025-12-01',
  gateway: { name: 'openclaw-gateway', port: 41937 },
  links: { telegram: 'quint_codevier_bot', workspace: '/home/quint/clawd/' },
}

export const founders = ['Ruud', 'Roland', 'Marijn', 'Bas'] as const

export const branches = [
  { id: 'operations', name: 'Operations', icon: '🔧', description: 'Security, monitoring & research' },
  { id: 'dev-squad', name: 'Dev Squad', icon: '💻', description: 'Backend, frontend & DevOps' },
  { id: 'playground', name: 'Playground', icon: '🎮', description: 'Experimentation & rapid prototyping' },
] as const

export type BranchId = typeof branches[number]['id']
