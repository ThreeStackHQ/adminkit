import express from 'express';
import cors from 'cors';
import { projectsRouter } from './routes/projects.js';
import { epicsRouter } from './routes/epics.js';
import { tasksRouter } from './routes/tasks.js';
import { githubRouter } from './routes/github.js';
import { moltbotWebhooksRouter } from './routes/moltbot-webhooks.js';
import { businessUnitsRouter } from './routes/businessUnits.js';
import { activityRouter } from './routes/activity.js';
import { moltbotRouter } from './routes/moltbot.js';
import { settingsRouter } from './routes/settings.js';
import { statsRouter } from './routes/stats.js';
import { usersRouter } from './routes/users.js';
import { authRouter } from './routes/auth.js';
import { commentsRouter } from './routes/comments.js';
import { quintRouter } from './routes/quint.js';
import { credentialsRouter } from './routes/credentials.js';
import { projectVariablesRouter } from './routes/projectVariables.js';
import { platformLinksRouter } from './routes/platformLinks.js';
import { discordRouter } from './routes/discord.js';
import { supportCodesRouter } from './routes/supportCodes.js';
import { reportsRouter } from './routes/reports.js';
import { uploadsRouter } from './routes/uploads.js';
import { chatRouter } from './routes/chat.js';
import { deploysRouter } from './routes/deploys.js';
import { messagesRouter } from './routes/messages.js';
import { notificationsRouter } from './routes/notifications.js';
import { reviewsRouter } from './routes/reviews.js';
import { memoryRouter } from './routes/memory.js';
import { meetingsRouter } from './routes/meetings.js';
import { timeEntriesRouter } from './routes/timeEntries.js';
import { branchesRouter } from './routes/branches.js';
import { releasesRouter } from './routes/releases.js';
import { aiModelsRouter } from './routes/aiModels.js';
import { playgroundRouter } from './routes/playground.js';
import { agentsRouter } from './routes/agents.js';
import { emailRouter } from './routes/email.js';
import { smsRouter } from './routes/sms.js';
import { healthRouter } from './routes/health.js';
import { auditLogsRouter } from './routes/audit-logs.js';
import { monitoringRouter } from './routes/monitoring.js';
import { deploymentsRouter } from './routes/deployments.js';
import { searchRouter } from './routes/search.js';
import { webhookHealthRouter } from './routes/webhookHealth.js';
import { officeRouter } from './routes/office.js';
import { optionalAuth, requireAuth } from './middleware/auth.js';

export function createApp(): express.Application {
  const app = express();

  // Middleware
  app.use(cors());
  // Raw body capture for Discord signature verification
  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(optionalAuth);

  // Health check
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '0.1.0',
    });
  });

  // Public routes (no auth required — have own auth or are public by design)
  app.use('/api/auth', authRouter);
  app.use('/api/github', githubRouter);
  app.use('/api/webhooks/moltbot', moltbotWebhooksRouter);
  app.use('/api/webhooks', deploysRouter);
  app.use('/api/quint', quintRouter);      // Has own quintAuth middleware
  app.use('/api/memory', memoryRouter);    // Has own quintAuth middleware
  app.use('/api/health', healthRouter);
  app.use('/api/discord', discordRouter);  // Webhook receiver, has own auth
  app.use('/api/playground', playgroundRouter); // Public: Agent Playground dashboard
  app.use('/api/agents', agentsRouter);          // Public: Agent Family Tree

  // Protected routes (require authenticated user via JWT)
  app.use('/api/projects', requireAuth, projectsRouter);
  app.use('/api/epics', requireAuth, epicsRouter);
  app.use('/api/tasks', requireAuth, tasksRouter);
  app.use('/api/business-units', requireAuth, businessUnitsRouter);
  app.use('/api/activity', requireAuth, activityRouter);
  app.use('/api/moltbot', requireAuth, moltbotRouter);
  app.use('/api/settings', requireAuth, settingsRouter);
  app.use('/api/stats', requireAuth, statsRouter);
  app.use('/api/users', requireAuth, usersRouter);
  app.use('/api/comments', requireAuth, commentsRouter);
  app.use('/api/credentials', requireAuth, credentialsRouter);
  app.use('/api/projects/:id/variables', requireAuth, projectVariablesRouter);
  app.use('/api/platform-link', requireAuth, platformLinksRouter);
  app.use('/api/support-codes', requireAuth, supportCodesRouter);
  app.use('/api/reports', requireAuth, reportsRouter);
  app.use('/api/uploads', requireAuth, uploadsRouter);
  app.use('/api/chat', requireAuth, chatRouter);
  app.use('/api/messages', requireAuth, messagesRouter);
  app.use('/api/notifications', requireAuth, notificationsRouter);
  app.use('/api/reviews', requireAuth, reviewsRouter);
  app.use('/api/meetings', requireAuth, meetingsRouter);
  app.use('/api', requireAuth, timeEntriesRouter);
  app.use('/api/branches', requireAuth, branchesRouter);
  app.use('/api/releases', requireAuth, releasesRouter);
  app.use('/api/ai', requireAuth, aiModelsRouter);
  app.use('/api/email', requireAuth, emailRouter);
  app.use('/api/sms', requireAuth, smsRouter);
  app.use('/api/audit-logs', requireAuth, auditLogsRouter);
  app.use('/api/monitoring', requireAuth, monitoringRouter);
  app.use('/api/deployments', requireAuth, deploymentsRouter);
  app.use('/api/search', requireAuth, searchRouter);
  app.use('/api/webhook-health', requireAuth, webhookHealthRouter);
  app.use('/api/office', requireAuth, officeRouter);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Error handler
  app.use(
    (
      err: Error,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      console.error(`Error on ${req.method} ${req.url}:`, err.stack || err.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  return app;
}
