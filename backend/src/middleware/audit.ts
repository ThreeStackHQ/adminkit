import { Request, Response, NextFunction } from 'express'
import { db, auditLogs } from '../db/index.js'

/**
 * Audit middleware to log mutations (create/update/delete)
 * 
 * Captures the before/after state of entities and logs them to audit_logs table.
 * 
 * Usage:
 *   router.post('/tasks', auditMiddleware('tasks', 'create'), async (req, res) => {...})
 *   router.patch('/tasks/:id', auditMiddleware('tasks', 'update'), async (req, res) => {...})
 *   router.delete('/tasks/:id', auditMiddleware('tasks', 'delete'), async (req, res) => {...})
 */
export function auditMiddleware(
  entityType: string,
  action: 'create' | 'update' | 'delete'
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Store original methods
    const originalJson = res.json.bind(res)
    const originalSend = res.send.bind(res)

    // Capture the response data
    let responseData: any = null

    // Override res.json to capture response
    res.json = function (data: any) {
      responseData = data
      return originalJson(data)
    } as any

    // Override res.send to capture response
    res.send = function (data: any) {
      if (typeof data === 'object') {
        responseData = data
      }
      return originalSend(data)
    } as any

    // Store pre-update state for update/delete actions
    if (action === 'update' || action === 'delete') {
      // The old value will be fetched in the route handler if needed
      // We'll use res.locals to pass data between middleware and route
      res.locals.auditAction = action
      res.locals.auditEntityType = entityType
      res.locals.auditOldValue = null // Route handler should set this
    }

    // Override res.on('finish') to log after response is sent
    res.on('finish', async () => {
      try {
        // Only log successful operations (2xx status codes)
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const userId = (req as any).user?.id || null
          let entityId: string | null = null
          let newValue: any = null
          let oldValue: any = null

          if (action === 'create' && responseData?.data?.id) {
            entityId = responseData.data.id
            newValue = responseData.data
          } else if (action === 'update') {
            // req.params.id can be string | string[], ensure it's string
            const paramId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
            entityId = paramId || responseData?.data?.id
            oldValue = res.locals.auditOldValue || null
            newValue = responseData?.data || null
          } else if (action === 'delete') {
            // req.params.id can be string | string[], ensure it's string
            const paramId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
            entityId = paramId
            oldValue = res.locals.auditOldValue || null
          }

          if (entityId) {
            await db.insert(auditLogs).values({
              entityType,
              entityId,
              action,
              oldValue: oldValue as any,
              newValue: newValue as any,
              userId,
            } as any)
          }
        }
      } catch (error) {
        // Log error but don't fail the request
        console.error('Audit logging failed:', error)
      }
    })

    next()
  }
}

/**
 * Helper to capture old value before update/delete
 * Call this in your route handler before modifying the entity
 */
export function setAuditOldValue(res: Response, oldValue: any) {
  res.locals.auditOldValue = oldValue
}
