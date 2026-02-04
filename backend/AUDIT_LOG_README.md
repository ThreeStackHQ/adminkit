# Audit Log Implementation (CV-T20)

## Overview

The audit log system tracks all mutations (create, update, delete) on key entities in OpsHub:
- **Tasks**
- **Projects**
- **Epics**
- **Ideas**

Every change is logged with:
- Entity type and ID
- Action performed (create/update/delete)
- Old value (for update/delete)
- New value (for create/update)
- User who performed the action
- Timestamp

## Database Schema

### `audit_logs` Table

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(100) NOT NULL,  -- 'tasks', 'projects', 'epics', 'ideas'
  entity_id UUID NOT NULL,
  action audit_action NOT NULL,       -- 'create', 'update', 'delete'
  old_value JSONB,                    -- Previous state (null for create)
  new_value JSONB,                    -- New state (null for delete)
  user_id UUID REFERENCES users(id),
  timestamp TIMESTAMP DEFAULT NOW()
);
```

## API Endpoints

### GET /api/audit-logs

Fetch audit logs with optional filters.

**Query Parameters:**
- `entityType` (optional): Filter by entity type (`tasks`, `projects`, `epics`, `ideas`)
- `entityId` (optional): Filter by specific entity UUID
- `action` (optional): Filter by action (`create`, `update`, `delete`)
- `userId` (optional): Filter by user UUID
- `limit` (optional): Number of results (default: 50, max: 100)
- `offset` (optional): Pagination offset (default: 0)

**Response:**
```json
{
  "status": "success",
  "data": [
    {
      "id": "uuid",
      "entityType": "tasks",
      "entityId": "uuid",
      "action": "update",
      "oldValue": { "status": "todo", "title": "Old Title" },
      "newValue": { "status": "in_progress", "title": "New Title" },
      "userId": "uuid",
      "timestamp": "2026-02-04T06:00:00.000Z",
      "user": {
        "id": "uuid",
        "name": "John Doe",
        "email": "john@example.com"
      }
    }
  ],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "total": 150
  }
}
```

### GET /api/audit-logs/:entityType/:entityId

Fetch complete audit history for a specific entity.

**Example:**
```bash
GET /api/audit-logs/tasks/550e8400-e29b-41d4-a716-446655440000
```

**Response:**
```json
{
  "status": "success",
  "data": [
    { "id": "...", "action": "create", ... },
    { "id": "...", "action": "update", ... },
    { "id": "...", "action": "update", ... }
  ]
}
```

## Middleware Usage

### Automatic Audit Logging

The `auditMiddleware` automatically captures mutations on routes:

```typescript
import { auditMiddleware, setAuditOldValue } from '../middleware/audit.js'

// Create
router.post('/tasks', auditMiddleware('tasks', 'create'), async (req, res) => {
  // ... create logic
  res.status(201).json({ status: 'success', data: newTask })
})

// Update
router.patch('/tasks/:id', auditMiddleware('tasks', 'update'), async (req, res) => {
  // Fetch existing before updating
  const existing = await db.query.tasks.findFirst({ where: eq(tasks.id, id) })
  setAuditOldValue(res, existing)  // Store old value for audit
  
  // ... update logic
  res.json({ status: 'success', data: updatedTask })
})

// Delete
router.delete('/tasks/:id', auditMiddleware('tasks', 'delete'), async (req, res) => {
  const existing = await db.query.tasks.findFirst({ where: eq(tasks.id, id) })
  setAuditOldValue(res, existing)
  
  // ... delete logic
  res.status(204).send()
})
```

### How It Works

1. **Middleware intercepts the request** before the route handler
2. **Captures the response** after the route handler completes
3. **On success (2xx)**, logs the audit entry with:
   - Entity type and ID
   - Action performed
   - Old/new values (JSONB)
   - User ID from `req.user`
   - Current timestamp

4. **Failures are logged** but don't break the request

## Routes with Audit Logging

✅ **Implemented:**
- `POST /api/tasks` (create)
- `PATCH /api/tasks/:id` (update)
- `DELETE /api/tasks/:id` (delete)
- `POST /api/projects` (create)
- `PATCH /api/projects/:id` (update)
- `DELETE /api/projects/:id` (delete)
- `POST /api/epics` (create)
- `PATCH /api/epics/:id` (update)
- `DELETE /api/epics/:id` (delete)
- `POST /api/quint/ideas` (create)
- `PATCH /api/quint/ideas/:id` (update)

## Migration

Apply the migration to create the audit_logs table:

```bash
cd backend
npm run db:push
```

Or manually apply:
```bash
psql -h localhost -U postgres -d opshub < drizzle/0000_material_mandrill.sql
```

## Testing

### Create a Task
```bash
curl -X POST http://localhost:3001/api/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "uuid",
    "title": "Test Task"
  }'
```

### View Audit Logs for That Task
```bash
curl http://localhost:3001/api/audit-logs/tasks/[task-id]
```

### Filter All Task Creations
```bash
curl "http://localhost:3001/api/audit-logs?entityType=tasks&action=create"
```

## Security Considerations

- ✅ Audit logs are **append-only** (no update/delete endpoints)
- ✅ User ID is captured from authenticated session (`req.user`)
- ✅ Sensitive fields in `oldValue`/`newValue` should be redacted if needed (future enhancement)
- ✅ Only successful operations (2xx) are logged

## Future Enhancements

- [ ] Audit log retention policy (auto-archive old logs)
- [ ] Redaction of sensitive fields (passwords, tokens)
- [ ] Real-time audit feed via WebSocket
- [ ] Admin-only access to audit logs
- [ ] Export audit logs (CSV, JSON)

---

**Implementation Date:** February 4, 2026  
**Author:** Corey (Sonnet Worker Agent)  
**Task:** CV-T20
