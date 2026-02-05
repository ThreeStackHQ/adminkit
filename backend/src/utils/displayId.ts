import { db } from '../db/index.js'
import { businessUnits, projects, tasks, epics, bugReports, ideas } from '../db/schema.js'
import { eq, sql, like } from 'drizzle-orm'

type EntityType = 'P' | 'E' | 'T' | 'B' | 'F' | 'I'

/**
 * Generate a display ID like CV-T42 or SM-B1
 * Finds the highest existing number for the business unit + type, then increments.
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
  const prefix = `${code}-${type}`

  // Select the appropriate table based on entity type
  let tableName: string
  switch (type) {
    case 'T':
      tableName = 'tasks'
      break
    case 'E':
      tableName = 'epics'
      break
    case 'B':
      tableName = 'bug_reports'
      break
    case 'F':
    case 'I':
      tableName = 'ideas'
      break
    case 'P':
      tableName = 'projects'
      break
    default:
      throw new Error(`Unknown entity type: ${type}`)
  }

  // Get the highest existing number for this prefix
  // Example: for "CV-T", we extract numbers from "CV-T1", "CV-T42", "CV-T127", etc.
  const result = await db.execute(sql.raw(`
    SELECT MAX(CAST(SUBSTRING(display_id FROM ${prefix.length + 1}) AS INTEGER)) as max_num
    FROM ${tableName}
    WHERE display_id LIKE '${prefix}%'
  `))

  const maxNum = (result as any)[0]?.max_num || (result as any).rows?.[0]?.max_num || 0
  const nextNum = parseInt(String(maxNum)) + 1

  return `${prefix}${nextNum}`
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
