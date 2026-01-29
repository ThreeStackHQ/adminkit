import 'dotenv/config'
import { db, businessUnits, projects, epics, tasks, users, activityLog } from './index.js'
import { eq } from 'drizzle-orm'

async function seed() {
  console.log('Seeding database with real CodeVier data...')

  // 1. Business Units (from production)
  console.log('  Creating business units...')
  const units = [
    { name: 'CodeVier', slug: 'codevier' },
    { name: 'SolveMatiq', slug: 'solvematiq' },
    { name: 'ServeMatiq', slug: 'servematiq' },
  ]

  const createdUnits: Record<string, string> = {}
  for (const unit of units) {
    const [result] = await db
      .insert(businessUnits)
      .values(unit)
      .onConflictDoNothing({ target: businessUnits.slug })
      .returning()

    if (result) {
      createdUnits[unit.slug] = result.id
      console.log(`    + ${unit.name}`)
    } else {
      const existing = await db.query.businessUnits.findFirst({
        where: eq(businessUnits.slug, unit.slug),
      })
      if (existing) createdUnits[unit.slug] = existing.id
      console.log(`    ~ ${unit.name} (exists)`)
    }
  }

  // 2. Default user
  console.log('  Creating default user...')
  let userId: string
  const [user] = await db
    .insert(users)
    .values({ email: 'ruud@codevier.com', name: 'Ruud' } as any)
    .onConflictDoNothing({ target: users.email })
    .returning()

  if (user) {
    userId = user.id
    console.log(`    + ${user.name} (${user.email})`)
  } else {
    const existing = await db.query.users.findFirst({ where: eq(users.email, 'ruud@codevier.com') })
    userId = existing!.id
    console.log('    ~ User exists')
  }

  // 3. Projects (from production API + Coolify)
  console.log('  Creating projects...')
  const projectData = [
    // CV-P-001 - The main platform (in-progress, deployed on Coolify)
    {
      name: 'CodeVier Operations Hub',
      slug: 'codevier-ops-hub',
      description: 'Internal operations platform for project management and infrastructure provisioning',
      status: 'active' as const,
      businessUnitId: createdUnits['codevier'],
      frontendUrl: 'https://codevier.com',
      backendUrl: 'https://api.codevier.com',
      githubRepo: 'CodeVier',
      githubOwner: 'CodeVier',
      coolifyProjectUuid: 'g4cgsksco0o484gcg80k8w0c',
      coolifyFrontendUuid: 'bco0gsks40wowg8o4wgcowcw',
      coolifyBackendUuid: 'pwksggw44ko0gsgc4go48c4g',
      coolifyDbUuid: 'esoks8c0goo40w4c8gk0s4ss',
    },
    // CV-P-004 - Schedular (newest, deployed on Coolify)
    {
      name: 'Schedular',
      slug: 'schedular',
      description: 'Global OS for Service Businesses - Scheduling, invoicing, and client management platform for personal trainers, barbers, therapists, and other service professionals.',
      status: 'active' as const,
      businessUnitId: createdUnits['codevier'],
      frontendUrl: 'https://schedular.codevier.com',
      githubRepo: 'Schedular',
      githubOwner: 'CodeVier',
      coolifyProjectUuid: 'lcs8sk04kcgsg8cg4wwo4o4c',
      coolifyFrontendUuid: 'kwsskcogskg44044c880k4kg',
      coolifyDbUuid: 'nkk4kcgw0gwwcwocgkc0o4c0',
    },
    // CV-P-003 - PlaylistVault (scaffold completed, Coolify deployed)
    {
      name: 'PlaylistVault',
      slug: 'playlistvault',
      description: 'SaaS application that lets users sign in with Spotify, manually back up all their Spotify playlists into versioned snapshots stored in Postgres, and download those backups as JSON.',
      status: 'active' as const,
      businessUnitId: createdUnits['servematiq'],
      githubRepo: 'PlaylistVault',
      githubOwner: 'CodeVier',
      coolifyProjectUuid: 'b88ks4ss4w8o8og84wcoksk8',
    },
    // SM-P-001 - SolveMatiq Website (Coolify deployed)
    {
      name: 'SolveMatiq Website',
      slug: 'solvematiq-website',
      description: 'SolveMatiq public facing Website. The main purpose of the site is marketing to acquire new customers.',
      status: 'draft' as const,
      businessUnitId: createdUnits['solvematiq'],
      githubRepo: 'SolveMatiq-Website',
      githubOwner: 'CodeVier',
      coolifyProjectUuid: 'jk04go04c0so480okgkg8wwk',
    },
    // SV-P-001 - AI Hub (Coolify deployed)
    {
      name: 'AI Hub',
      slug: 'ai-hub',
      description: 'Base for the different AI integrations platform. Each AI service should have its own project.',
      status: 'draft' as const,
      businessUnitId: createdUnits['servematiq'],
      githubRepo: 'AI-Hub',
      githubOwner: 'CodeVier',
      coolifyProjectUuid: 'qwcssg0k0owkgkgckcgg88so',
    },
    // CV-P-002 - CodeVier Business (no GitHub, internal)
    {
      name: 'CodeVier Business',
      slug: 'codevier-business',
      description: 'All non coding business tasks',
      status: 'active' as const,
      businessUnitId: createdUnits['codevier'],
    },
    // TrainerTime (Coolify deployed, ServeMatiq)
    {
      name: 'TrainerTime',
      slug: 'trainertime',
      description: 'SaaS platform for personal trainers (ServeMatiq)',
      status: 'draft' as const,
      businessUnitId: createdUnits['servematiq'],
      coolifyProjectUuid: 'n0kkosggsoosskc04gwk4s8w',
    },
    // AgentNexus (Coolify deployed, CodeVier)
    {
      name: 'AgentNexus',
      slug: 'agentnexus',
      description: 'Multi-agent workspace for CodeVier Nexus Hub',
      status: 'active' as const,
      businessUnitId: createdUnits['codevier'],
      coolifyProjectUuid: 'vc0s84k8gk8kwg8oog48o0gw',
    },
  ]

  const createdProjects: Record<string, string> = {}
  for (const p of projectData) {
    const [result] = await db
      .insert(projects)
      .values(p as any)
      .onConflictDoNothing()
      .returning()

    if (result) {
      createdProjects[p.slug] = result.id
      console.log(`    + ${p.name}`)
    } else {
      console.log(`    ~ ${p.name} (skipped)`)
    }
  }

  // 4. Epics (for the Ops Hub - these are real based on the plan)
  console.log('  Creating epics...')
  const epicData = [
    // CodeVier Ops Hub epics (real phases from the plan)
    {
      projectId: createdProjects['codevier-ops-hub'],
      title: 'Foundation & Database Setup',
      description: 'Next.js 15 project, Drizzle ORM, PostgreSQL schema, Express backend, environment config',
      status: 'completed' as const,
      githubMilestoneNumber: 1,
    },
    {
      projectId: createdProjects['codevier-ops-hub'],
      title: 'Platform Settings & Secrets',
      description: 'Encrypted settings management with DB storage and env fallback',
      status: 'completed' as const,
      githubMilestoneNumber: 2,
    },
    {
      projectId: createdProjects['codevier-ops-hub'],
      title: 'UI Design & Components',
      description: 'Google Stitch designs converted to React components with Tailwind CSS',
      status: 'in_progress' as const,
      githubMilestoneNumber: 3,
    },
    {
      projectId: createdProjects['codevier-ops-hub'],
      title: 'GitHub Integration',
      description: 'Bi-directional sync of issues, milestones, and webhooks',
      status: 'planned' as const,
      githubMilestoneNumber: 4,
    },
    {
      projectId: createdProjects['codevier-ops-hub'],
      title: 'Infrastructure Provisioning',
      description: 'Automated Coolify + Cloudflare + GitHub repo setup',
      status: 'planned' as const,
      githubMilestoneNumber: 5,
    },
    {
      projectId: createdProjects['codevier-ops-hub'],
      title: 'MoltBot Integration',
      description: 'Embedded chat with command routing and skill system',
      status: 'planned' as const,
      githubMilestoneNumber: 6,
    },
    // Schedular epics
    {
      projectId: createdProjects['schedular'],
      title: 'Core Platform',
      description: 'Authentication, user profiles, business setup flow',
      status: 'in_progress' as const,
      githubMilestoneNumber: 1,
    },
    {
      projectId: createdProjects['schedular'],
      title: 'Scheduling Engine',
      description: 'Calendar views, appointment booking, availability management',
      status: 'planned' as const,
      githubMilestoneNumber: 2,
    },
    {
      projectId: createdProjects['schedular'],
      title: 'Client Management',
      description: 'Client profiles, history, communication preferences',
      status: 'planned' as const,
      githubMilestoneNumber: 3,
    },
    // PlaylistVault epics
    {
      projectId: createdProjects['playlistvault'],
      title: 'Spotify Integration',
      description: 'OAuth sign-in, playlist fetching, backup snapshots',
      status: 'completed' as const,
      githubMilestoneNumber: 1,
    },
    {
      projectId: createdProjects['playlistvault'],
      title: 'Backup & Export',
      description: 'Versioned snapshots in Postgres, JSON export/download',
      status: 'in_progress' as const,
      githubMilestoneNumber: 2,
    },
  ]

  const createdEpics: Record<string, string> = {}
  for (const e of epicData) {
    if (!e.projectId) continue
    const [result] = await db.insert(epics).values(e as any).onConflictDoNothing().returning()
    if (result) {
      createdEpics[e.title] = result.id
      console.log(`    + ${e.title}`)
    }
  }

  // 5. Tasks
  console.log('  Creating tasks...')
  const taskData = [
    // Ops Hub - Foundation (completed)
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Foundation & Database Setup'], title: 'Initialize Next.js 15 with TypeScript', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Foundation & Database Setup'], title: 'Setup Drizzle ORM + PostgreSQL schema', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Foundation & Database Setup'], title: 'Express backend with API routes', status: 'done' as const, priority: 'high' as const, assigneeId: userId },

    // Ops Hub - Settings (completed)
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Platform Settings & Secrets'], title: 'AES-256-GCM encryption for secrets', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Platform Settings & Secrets'], title: 'Settings API with test connection', status: 'done' as const, priority: 'medium' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Platform Settings & Secrets'], title: 'Settings UI with inline editing', status: 'done' as const, priority: 'medium' as const, assigneeId: userId },

    // Ops Hub - UI Design (in progress)
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['UI Design & Components'], title: 'Dashboard page with real stats', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['UI Design & Components'], title: 'Projects page with API data', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['UI Design & Components'], title: 'Tasks Kanban with drag-and-drop', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['UI Design & Components'], title: 'Epics page with progress bars', status: 'done' as const, priority: 'medium' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['UI Design & Components'], title: 'Project detail page', status: 'done' as const, priority: 'medium' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['UI Design & Components'], title: 'MoltBot chat embed page', status: 'todo' as const, priority: 'medium' as const },

    // Ops Hub - GitHub Integration (planned)
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['GitHub Integration'], title: 'Webhook signature verification', status: 'todo' as const, priority: 'high' as const },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['GitHub Integration'], title: 'Issue sync on webhook event', status: 'backlog' as const, priority: 'medium' as const },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['GitHub Integration'], title: 'Milestone to epic bi-directional sync', status: 'backlog' as const, priority: 'medium' as const },

    // Ops Hub - Provisioning (planned)
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Infrastructure Provisioning'], title: 'Full provisioning flow end-to-end test', status: 'backlog' as const, priority: 'critical' as const },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['Infrastructure Provisioning'], title: 'Retry logic for failed Coolify deploys', status: 'backlog' as const, priority: 'high' as const },

    // Ops Hub - MoltBot (planned)
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['MoltBot Integration'], title: 'MoltBot skill package for project ops', status: 'backlog' as const, priority: 'medium' as const },
    { projectId: createdProjects['codevier-ops-hub'], epicId: createdEpics['MoltBot Integration'], title: 'WebSocket connection to MoltBot gateway', status: 'backlog' as const, priority: 'medium' as const },

    // Schedular tasks
    { projectId: createdProjects['schedular'], epicId: createdEpics['Core Platform'], title: 'User authentication with email/password', status: 'in_progress' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['schedular'], epicId: createdEpics['Core Platform'], title: 'Business profile setup wizard', status: 'todo' as const, priority: 'high' as const },
    { projectId: createdProjects['schedular'], epicId: createdEpics['Core Platform'], title: 'Service catalog management', status: 'todo' as const, priority: 'medium' as const },
    { projectId: createdProjects['schedular'], epicId: createdEpics['Scheduling Engine'], title: 'Calendar week/month view', status: 'backlog' as const, priority: 'high' as const },
    { projectId: createdProjects['schedular'], epicId: createdEpics['Scheduling Engine'], title: 'Online booking page for clients', status: 'backlog' as const, priority: 'critical' as const },

    // PlaylistVault tasks
    { projectId: createdProjects['playlistvault'], epicId: createdEpics['Spotify Integration'], title: 'Spotify OAuth2 sign-in flow', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['playlistvault'], epicId: createdEpics['Spotify Integration'], title: 'Playlist fetch and display', status: 'done' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['playlistvault'], epicId: createdEpics['Backup & Export'], title: 'Versioned snapshot storage in Postgres', status: 'in_progress' as const, priority: 'high' as const },
    { projectId: createdProjects['playlistvault'], epicId: createdEpics['Backup & Export'], title: 'JSON export/download functionality', status: 'todo' as const, priority: 'medium' as const },

    // SolveMatiq Website
    { projectId: createdProjects['solvematiq-website'], title: 'Landing page design', status: 'backlog' as const, priority: 'medium' as const },
    { projectId: createdProjects['solvematiq-website'], title: 'SEO and analytics setup', status: 'backlog' as const, priority: 'low' as const },

    // CodeVier Business
    { projectId: createdProjects['codevier-business'], title: 'KvK registration finalization', status: 'in_progress' as const, priority: 'high' as const, assigneeId: userId },
    { projectId: createdProjects['codevier-business'], title: 'Brand guidelines document', status: 'todo' as const, priority: 'medium' as const },
  ]

  for (const t of taskData) {
    if (!t.projectId) continue
    const [result] = await db.insert(tasks).values(t as any).onConflictDoNothing().returning()
    if (result) {
      console.log(`    + ${t.title.substring(0, 55)}...`)
    }
  }

  // 6. Activity log
  console.log('  Creating activity log...')
  const activities = [
    { userId, projectId: createdProjects['codevier-ops-hub'], action: 'project_created', details: { name: 'CodeVier Operations Hub' } },
    { userId, projectId: createdProjects['codevier-ops-hub'], action: 'settings_updated', details: { key: 'COOLIFY_API_TOKEN', category: 'coolify' } },
    { userId, projectId: createdProjects['schedular'], action: 'project_created', details: { name: 'Schedular' } },
    { userId, projectId: createdProjects['playlistvault'], action: 'project_created', details: { name: 'PlaylistVault' } },
    { userId, projectId: createdProjects['solvematiq-website'], action: 'project_created', details: { name: 'SolveMatiq Website' } },
    { userId, projectId: createdProjects['ai-hub'], action: 'project_created', details: { name: 'AI Hub' } },
    { userId, projectId: createdProjects['codevier-business'], action: 'project_created', details: { name: 'CodeVier Business' } },
    { userId, projectId: createdProjects['trainertime'], action: 'project_created', details: { name: 'TrainerTime' } },
    { userId, projectId: createdProjects['agentnexus'], action: 'project_created', details: { name: 'AgentNexus' } },
  ]

  for (const a of activities) {
    if (!a.projectId) continue
    await db.insert(activityLog).values(a as any).onConflictDoNothing()
  }
  console.log(`    + ${activities.length} activity entries`)

  console.log('\nSeed complete!')
  process.exit(0)
}

seed().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
