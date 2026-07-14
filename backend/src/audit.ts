import { createHash } from "node:crypto";
import { db } from "./db.js";

const GENESIS_HASH = "0".repeat(64);

function getLastHash(): string {
  const row = db
    .prepare("SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1")
    .get() as { hash: string } | undefined;
  return row ? row.hash : GENESIS_HASH;
}

export interface AuditEntry {
  id: number;
  ts: string;
  event_type: string;
  actor: string;
  details: string;
  prev_hash: string;
  hash: string;
}

export function appendAuditLog(
  eventType: string,
  actor: string,
  details: Record<string, unknown>
): AuditEntry {
  const ts = new Date().toISOString();
  const prevHash = getLastHash();
  const detailsStr = JSON.stringify(details);
  const hash = createHash("sha256")
    .update(prevHash + ts + eventType + actor + detailsStr)
    .digest("hex");

  db.prepare(
    `INSERT INTO audit_log (ts, event_type, actor, details, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(ts, eventType, actor, detailsStr, prevHash, hash);

  const row = db
    .prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 1")
    .get() as unknown as AuditEntry;
  return row;
}

export function getAuditLog(): AuditEntry[] {
  return db
    .prepare("SELECT * FROM audit_log ORDER BY id ASC")
    .all() as unknown as AuditEntry[];
}

// Verifies the chain hasn't been tampered with — recomputes every hash in order.
export function verifyChainIntegrity(): boolean {
  const entries = getAuditLog();
  let prevHash = GENESIS_HASH;
  for (const entry of entries) {
    const expectedHash = createHash("sha256")
      .update(prevHash + entry.ts + entry.event_type + entry.actor + entry.details)
      .digest("hex");
    if (expectedHash !== entry.hash || entry.prev_hash !== prevHash) {
      return false;
    }
    prevHash = entry.hash;
  }
  return true;
}
