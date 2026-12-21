import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./repo";

const g = globalThis as unknown as { __opsDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (!g.__opsDb) {
    g.__opsDb = openDb(process.env.QUEUE_DB ?? path.join(process.cwd(), "data", "quickops.db"));
  }
  return g.__opsDb;
}
