import { db } from '../db/index.js'
import { businessUnits, projects } from '../db/schema.js'
import { eq, sql } from 'drizzle-orm'

type EntityType = 'P' | 'E' | 'T' | 'B' | 'F' | 'I'

/**
 * Generate a display ID like CV-T42 or SM-B1
 * Uses PostgreSQL sequences per business unit per entity type.
 * 
 * @param businessUnitId UUID of the business unit
 * @param type Entity type: P(roject), E(pic), T(ask), B(ug), F(eature), I(dea)
 * @returns Formatted display ID string (e.g. "CV-T42")
 */
export async function generateDisplayId(businessUnitId: string, type: EntityType): Promise<string> {
  // Look up business unit code
  const bu = await db.query.businessUnits.findFirst({
    where: eq(businessUnits.id, businessUnitId),
  })

  if (!bu || !(bu as any).code) {
    throw new Error(`Business unit not found or missing code: ${businessUnitId}`)
  }

  const code = (bu as any).code as string // e.g. 'CV', 'SM', 'SQ'
  const seqName = `display_id_seq_${code.toLowerCase()}_${type.toLowerCase()}`

  // Get next value from the sequence
  const result = await db.execute(sql.raw(`SELECT nextval('${seqName}') as next_val`))
  const nextVal = (result as any)[0]?.next_val || (result as any).rows?.[0]?.next_val

  if (!nextVal) {
    throw new Error(`Failed to get next value from sequence ${seqName}`)
  }

  return `${code}-${type}${nextVal}`
}

/**
 * Resolve business unit ID from a project ID.
 * Use this for entities (epics, tasks, bug reports) that reference a project.
 */
export async function getBusinessUnitIdFromProject(projectId: string): Promise<string> {
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
  })

  if (!project || !project.businessUnitId) {
    throw new Error(`Project not found or missing business unit: ${projectId}`)
  }

  return project.businessUnitId
}
