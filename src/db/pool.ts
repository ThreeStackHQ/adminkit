/**
 * Raw SQL helper using the postgres.js client.
 * Wraps results into a pg-Pool-like interface for compatibility.
 */
import postgres from 'postgres'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required')
}

const sql = postgres(connectionString)

/**
 * Pool-like query interface using postgres.js under the hood.
 * Use: const { rows } = await pool.query('SELECT ...', [params])
 */
const pool = {
  async query(text: string, params?: any[]) {
    // postgres.js uses tagged template literals, but we support parameterised queries
    const result = params?.length
      ? await sql.unsafe(text, params)
      : await sql.unsafe(text)
    return { rows: Array.from(result) }
  },
}

export default pool
