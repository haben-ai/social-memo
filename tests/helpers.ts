import { KeepDatabase } from '../src/database/db';

let n = 0;
/** A fresh, isolated database per test. */
export async function freshDb(): Promise<KeepDatabase> {
  const db = new KeepDatabase(`keep-test-${Date.now()}-${n++}`);
  await db.open();
  return db;
}

export const LONG_TEXT =
  'Shipping a vector database to production taught our team three lessons about indexing, latency and cost.\n\n1. Indexes are not free.\n2. Measure recall.';
