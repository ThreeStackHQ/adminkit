# Migration Instructions for CV-T153

## What was done:
- ✅ Drizzle schema updated with `PlaygroundTask` and `PlaygroundProject` models
- ✅ Migration SQL generated in `backend/drizzle/0000_third_stepford_cuckoos.sql`
- ✅ Standalone migration SQL created in `backend/add-playground-models.sql`
- ✅ Routes implemented in `backend/src/routes/playground.ts`
- ✅ Build passes (`npm run build`)
- ✅ PR created: #163

## What needs to be done:
The database migration needs to be applied to add the new tables.

### Option 1: Via psql (recommended)
```bash
# Find the OpsHub database container
DB=$(docker ps --format '{{.ID}}' --filter name=msskooocg8k48kwc00cwgw48 | head -1)

# Apply migration
docker exec -i $DB psql -U opshub -d codevier_ops_hub < backend/add-playground-models.sql
```

### Option 2: Via Drizzle Kit
```bash
cd backend
export DATABASE_URL="postgresql://opshub:<password>@10.0.1.20:5432/codevier_ops_hub"
npx drizzle-kit push
```

### Option 3: Manual SQL
Execute the SQL in `backend/add-playground-models.sql` directly via your preferred PostgreSQL client.

## Verification
After applying the migration, verify the tables exist:
```bash
docker exec -i $DB psql -U opshub -d codevier_ops_hub -c "\dt playground_*"
```

Expected output:
- `playground_projects`
- `playground_tasks`
