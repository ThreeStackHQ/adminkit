import { createAdminKitDb } from "@adminkit/db";

// Singleton AdminKit DB instance
let db: ReturnType<typeof createAdminKitDb> | null = null;

export function getDb() {
  if (!db) {
    db = createAdminKitDb();
  }
  return db;
}
