#!/bin/bash
# Database migration script
# Run this after deploying new code changes that include database schema updates

set -e

echo "🔄 Running database migrations..."

# Find the OpsHub database container
DB_CONTAINER=$(docker ps --format '{{.ID}}' --filter name=msskooocg8k48kwc00cwgw48 | head -1)

if [ -z "$DB_CONTAINER" ]; then
  echo "❌ Database container not found"
  exit 1
fi

echo "📦 Found database container: $DB_CONTAINER"

# Run all pending migrations
for migration in drizzle/*.sql; do
  if [ -f "$migration" ]; then
    echo "⚡ Applying $(basename $migration)..."
    docker exec -i "$DB_CONTAINER" psql -U opshub -d codevier_ops_hub < "$migration"
  fi
done

echo "✅ Migrations completed successfully"
