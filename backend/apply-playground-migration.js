// One-time migration script to add playground models
import postgres from 'postgres'
import fs from 'fs'
import 'dotenv/config'

const sql = postgres(process.env.DATABASE_URL || 'postgresql://opshub@10.0.1.20:5432/codevier_ops_hub')

const migrationSQL = fs.readFileSync('./add-playground-models.sql', 'utf-8')

try {
  console.log('Applying playground models migration...')
  await sql.unsafe(migrationSQL)
  console.log('✅ Migration applied successfully')
  await sql.end()
  process.exit(0)
} catch (error) {
  console.error('❌ Migration failed:', error.message)
  await sql.end()
  process.exit(1)
}
