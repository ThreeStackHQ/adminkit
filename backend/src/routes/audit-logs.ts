import { Router } from 'express'
import { db, auditLogs, users } from '../db/index.js'
import { eq, and, desc, sql } from 'drizzle-orm'
import { z } from 'zod'

export const auditLogsRouter = Router()

// Validation schema for query parameters
const getAuditLogsSchema = z.object({
  entityType: z.string().optional(),
  entityId: z.string().uuid().optional(),
  action: z.enum(['create', 'update', 'delete']).optional(),
  userId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
})

/**
 * GET /api/audit-logs
 * 
 * Fetch audit logs with optional filters
 * 
 * Query parameters:
 *   - entityType: Filter by entity type (tasks, projects, epics, ideas)
 *   - entityId: Filter by specific entity ID
 *   - action: Filter by action type (create, update, delete)
 *   - userId: Filter by user who performed the action
 *   - limit: Number of results to return (default: 50, max: 100)
 *   - offset: Pagination offset (default: 0)
 * 
 * Response:
 *   {
 *     status: 'success',
 *     data: AuditLog[],
 *     pagination: {
 *       limit: number,
 *       offset: number,
 *       total: number
 *     }
 *   }
 */
auditLogsRouter.get('/', async (req, res) => {
  try {
    // Validate query parameters
    const validation = getAuditLogsSchema.safeParse(req.query)
    
    if (!validation.success) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid query parameters',
        errors: validation.error.errors,
      })
    }

    const { entityType, entityId, action, userId, limit, offset } = validation.data

    // Build WHERE clause
    const conditions: any[] = []
    
    if (entityType) {
      conditions.push(eq(auditLogs.entityType, entityType))
    }
    
    if (entityId) {
      conditions.push(eq(auditLogs.entityId, entityId))
    }
    
    if (action) {
      conditions.push(eq(auditLogs.action, action))
    }
    
    if (userId) {
      conditions.push(eq(auditLogs.userId, userId))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    // Fetch audit logs with user information
    const logs = await db
      .select({
        id: auditLogs.id,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        action: auditLogs.action,
        oldValue: auditLogs.oldValue,
        newValue: auditLogs.newValue,
        userId: auditLogs.userId,
        timestamp: auditLogs.timestamp,
        user: {
          id: users.id,
          name: users.name,
          email: users.email,
        },
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(whereClause)
      .orderBy(desc(auditLogs.timestamp))
      .limit(limit)
      .offset(offset)

    // Get total count for pagination
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(whereClause)

    res.status(200).json({
      status: 'success',
      data: logs,
      pagination: {
        limit,
        offset,
        total: count,
      },
    })
  } catch (error) {
    console.error('Error fetching audit logs:', error)
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch audit logs',
    })
  }
})

/**
 * GET /api/audit-logs/:entityType/:entityId
 * 
 * Fetch audit history for a specific entity
 */
auditLogsRouter.get('/:entityType/:entityId', async (req, res) => {
  try {
    const { entityType, entityId } = req.params

    // Validate UUID
    const uuidSchema = z.string().uuid()
    const validation = uuidSchema.safeParse(entityId)

    if (!validation.success) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid entity ID format',
      })
    }

    const logs = await db
      .select({
        id: auditLogs.id,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        action: auditLogs.action,
        oldValue: auditLogs.oldValue,
        newValue: auditLogs.newValue,
        userId: auditLogs.userId,
        timestamp: auditLogs.timestamp,
        user: {
          id: users.id,
          name: users.name,
          email: users.email,
        },
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(
        and(
          eq(auditLogs.entityType, entityType),
          eq(auditLogs.entityId, entityId)
        )
      )
      .orderBy(desc(auditLogs.timestamp))

    res.status(200).json({
      status: 'success',
      data: logs,
    })
  } catch (error) {
    console.error('Error fetching entity audit history:', error)
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch audit history',
    })
  }
})
