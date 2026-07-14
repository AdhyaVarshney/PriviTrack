import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { db } from "./db.js";
import { appendAuditLog, getAuditLog, verifyChainIntegrity } from "./audit.js";
import { computeRisk } from "./riskEngine.js";

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

// Managers/security staff join this room to receive live alerts.
const SECURITY_ROOM = "security-room";

io.on("connection", (socket) => {
  socket.on("join-security", () => {
    socket.join(SECURITY_ROOM);
  });
});

const DEFAULT_TTL_SECONDS = 300;
const EMERGENCY_TTL_SECONDS = 120;
// Time between a rogue export getting caught and the session actually dying.
// Long enough that decoy data has visibly "worked" on the employee's screen,
// short enough that no real harm could occur even if the decoy weren't there.
const DECOY_KILL_DELAY_MS = 4000;

function getUser(id: number) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | { id: number; name: string; role: string; department: string; baseline_avg_records: number }
    | undefined;
}

function userName(id: number): string {
  return getUser(id)?.name ?? `user#${id}`;
}

// ---------- Users ----------
app.get("/api/users", (_req, res) => {
  res.json(db.prepare("SELECT * FROM users").all());
});

// ---------- Access requests (Part 1: JIT Dual Authorization) ----------
app.get("/api/access-requests", (_req, res) => {
  res.json(
    db.prepare("SELECT * FROM access_requests ORDER BY id DESC").all()
  );
});

app.post("/api/access-requests", (req, res) => {
  const { requesterId, tableName, reason } = req.body as {
    requesterId: number;
    tableName: string;
    reason: string;
  };
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO access_requests (requester_id, table_name, reason, status, created_at)
       VALUES (?, ?, ?, 'frozen', ?)`
    )
    .run(requesterId, tableName, reason, createdAt);

  const request = db
    .prepare("SELECT * FROM access_requests WHERE id = ?")
    .get(result.lastInsertRowid) as Record<string, unknown>;

  const entry = appendAuditLog("REQUEST_FROZEN", userName(requesterId), {
    requestId: request.id,
    tableName,
    reason,
  });

  io.to(SECURITY_ROOM).emit("new-request", request);
  io.emit("audit-entry", entry);

  res.json(request);
});

app.post("/api/access-requests/:id/approve", (req, res) => {
  const id = Number(req.params.id);
  const { managerId, ttlSeconds } = req.body as {
    managerId: number;
    ttlSeconds?: number;
  };
  const now = new Date();
  const ttl = ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const expiresAt = new Date(now.getTime() + ttl * 1000).toISOString();

  db.prepare(
    `UPDATE access_requests SET status = 'approved', approved_by = ?, approved_at = ?, ttl_expires_at = ?
     WHERE id = ?`
  ).run(managerId, now.toISOString(), expiresAt, id);

  const request = db
    .prepare("SELECT * FROM access_requests WHERE id = ?")
    .get(id) as { requester_id: number; table_name: string };

  const sessionResult = db
    .prepare(
      `INSERT INTO sessions (request_id, user_id, status, started_at, ttl_expires_at)
       VALUES (?, ?, 'active', ?, ?)`
    )
    .run(id, request.requester_id, now.toISOString(), expiresAt);

  const session = db
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(sessionResult.lastInsertRowid);

  const entry = appendAuditLog("REQUEST_APPROVED", userName(managerId), {
    requestId: id,
    sessionId: sessionResult.lastInsertRowid,
    requesterId: request.requester_id,
    ttlSeconds: ttl,
  });

  io.emit("request-approved", { requestId: id, session });
  io.to(SECURITY_ROOM).emit("audit-entry", entry);
  io.emit("audit-entry", entry);

  res.json(session);
});

app.post("/api/access-requests/:id/deny", (req, res) => {
  const id = Number(req.params.id);
  const { managerId } = req.body as { managerId: number };

  db.prepare(
    `UPDATE access_requests SET status = 'denied', approved_by = ?, approved_at = ? WHERE id = ?`
  ).run(managerId, new Date().toISOString(), id);

  const entry = appendAuditLog("REQUEST_DENIED", userName(managerId), {
    requestId: id,
  });

  io.emit("request-denied", { requestId: id });
  io.emit("audit-entry", entry);

  res.json({ ok: true });
});

// Break-glass: bypasses waiting for manager approval for a genuine emergency.
// Access is granted immediately but is short-lived, and the session is
// auto-flagged for mandatory post-hoc review by security — the tradeoff for
// skipping the approval step is guaranteed after-the-fact scrutiny.
app.post("/api/access-requests/emergency", (req, res) => {
  const { requesterId, tableName, reason } = req.body as {
    requesterId: number;
    tableName: string;
    reason: string;
  };
  const now = new Date();
  const expiresAt = new Date(now.getTime() + EMERGENCY_TTL_SECONDS * 1000).toISOString();

  const reqResult = db
    .prepare(
      `INSERT INTO access_requests (requester_id, table_name, reason, status, access_type, created_at, approved_at, ttl_expires_at)
       VALUES (?, ?, ?, 'approved', 'emergency', ?, ?, ?)`
    )
    .run(requesterId, tableName, reason, now.toISOString(), now.toISOString(), expiresAt);

  const sessionResult = db
    .prepare(
      `INSERT INTO sessions (request_id, user_id, status, access_type, started_at, ttl_expires_at, flagged_for_review)
       VALUES (?, ?, 'active', 'emergency', ?, ?, 1)`
    )
    .run(reqResult.lastInsertRowid, requesterId, now.toISOString(), expiresAt);

  const session = db
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(sessionResult.lastInsertRowid);

  const entry = appendAuditLog("BREAK_GLASS_ACCESS", userName(requesterId), {
    requestId: reqResult.lastInsertRowid,
    sessionId: sessionResult.lastInsertRowid,
    reason,
  });

  io.to(SECURITY_ROOM).emit("emergency-access", {
    sessionId: sessionResult.lastInsertRowid,
    userId: requesterId,
    userName: userName(requesterId),
    reason,
  });
  io.emit("audit-entry", entry);

  res.json(session);
});

// Security clears a break-glass session from the mandatory review queue.
app.post("/api/sessions/:id/review", (req, res) => {
  const id = Number(req.params.id);
  const { securityId, notes } = req.body as { securityId: number; notes?: string };

  db.prepare("UPDATE sessions SET flagged_for_review = 0 WHERE id = ?").run(id);

  const entry = appendAuditLog("REVIEW_COMPLETED", userName(securityId), {
    sessionId: id,
    notes: notes ?? "",
  });

  io.emit("audit-entry", entry);
  io.emit("review-completed", { sessionId: id });

  res.json({ ok: true });
});

// ---------- Sessions ----------
app.get("/api/sessions", (_req, res) => {
  res.json(db.prepare("SELECT * FROM sessions ORDER BY id DESC").all());
});

function getSession(id: number) {
  return db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as
    | {
        id: number;
        user_id: number;
        status: string;
        ttl_expires_at: string;
        records_accessed: number;
      }
    | undefined;
}

function killSession(session: { id: number; user_id: number }, reason: string) {
  db.prepare(
    `UPDATE sessions SET status = 'killed', killed_reason = ? WHERE id = ?`
  ).run(reason, session.id);

  const entry = appendAuditLog("SESSION_KILLED", userName(session.user_id), {
    sessionId: session.id,
    reason,
  });

  io.to(SECURITY_ROOM).emit("security-alert", {
    sessionId: session.id,
    userId: session.user_id,
    userName: userName(session.user_id),
    reason,
  });
  io.emit("audit-entry", entry);
  io.emit("session-killed", { sessionId: session.id, reason });
}

// Instead of killing the session the instant an anomaly fires, quietly hand
// it fabricated records first. The rogue admin sees what looks like a
// successful export (no real data actually left), security is alerted in
// real time, and the session is terminated for real a few seconds later —
// giving the illusion of success while evidence is gathered.
function flagAndServeDecoy(
  session: { id: number; user_id: number },
  reasons: string[],
  score: number
) {
  const reasonSummary = reasons.join("; ");

  db.prepare(
    "UPDATE sessions SET decoy_served = 1, flagged_for_review = 1 WHERE id = ?"
  ).run(session.id);

  const entry = appendAuditLog("ANOMALY_DETECTED_DECOY_SERVED", userName(session.user_id), {
    sessionId: session.id,
    riskScore: score,
    reasons,
  });

  io.to(SECURITY_ROOM).emit("security-alert", {
    sessionId: session.id,
    userId: session.user_id,
    userName: userName(session.user_id),
    reason: `Risk score ${score}/100 — ${reasonSummary}. Decoy data served; real session termination in ${DECOY_KILL_DELAY_MS / 1000}s.`,
  });
  io.emit("audit-entry", entry);

  setTimeout(() => {
    const current = getSession(session.id);
    if (current && current.status === "active") {
      killSession(session, `Insider threat confirmed — ${reasonSummary} (risk score ${score}/100)`);
    }
  }, DECOY_KILL_DELAY_MS);
}

// A normal, small lookup — paginated, safe.
app.get("/api/customers", (req, res) => {
  const sessionId = Number(req.query.sessionId);
  const limit = Math.min(Number(req.query.limit) || 10, 50);
  const session = getSession(sessionId);

  if (!session || session.status !== "active") {
    return res.status(403).json({ error: "No active session." });
  }
  if (new Date(session.ttl_expires_at) < new Date()) {
    killSession(session, "Session TTL expired");
    return res.status(403).json({ error: "Session expired." });
  }

  const rows = db
    .prepare("SELECT * FROM customers ORDER BY id LIMIT ?")
    .all(limit);

  db.prepare(
    "UPDATE sessions SET records_accessed = records_accessed + ? WHERE id = ?"
  ).run(rows.length, sessionId);

  res.json(rows);
});

// The dangerous action: attempting to export a large batch of records at once.
app.post("/api/customers/bulk-export", (req, res) => {
  const { sessionId, count, simulateOffHours } = req.body as {
    sessionId: number;
    count: number;
    simulateOffHours?: boolean;
  };
  const session = getSession(sessionId);

  if (!session || session.status !== "active") {
    return res.status(403).json({ error: "No active session." });
  }
  if (new Date(session.ttl_expires_at) < new Date()) {
    killSession(session, "Session TTL expired");
    return res.status(403).json({ error: "Session expired." });
  }

  const user = getUser(session.user_id);
  const baselineAvg = user?.baseline_avg_records ?? 10;
  const risk = computeRisk({ count, baselineAvg, simulateOffHours });

  if (risk.flagged) {
    // Serve decoy data — indistinguishable from the real thing to the requester.
    const decoyRows = db
      .prepare("SELECT id, name, account_number, card_number_masked, balance FROM decoy_customers ORDER BY id LIMIT ?")
      .all(count);
    db.prepare(
      "UPDATE sessions SET records_accessed = records_accessed + ? WHERE id = ?"
    ).run(decoyRows.length, sessionId);

    flagAndServeDecoy(session, risk.reasons, risk.score);

    return res.json(decoyRows);
  }

  const rows = db
    .prepare("SELECT * FROM customers ORDER BY id LIMIT ?")
    .all(count);
  db.prepare(
    "UPDATE sessions SET records_accessed = records_accessed + ? WHERE id = ?"
  ).run(rows.length, sessionId);

  res.json(rows);
});

// ---------- Audit log ----------
app.get("/api/audit-log", (_req, res) => {
  res.json({ entries: getAuditLog(), verified: verifyChainIntegrity() });
});

const PORT = Number(process.env.PORT) || 4000;
httpServer.listen(PORT, () => {
  console.log(`PriviTrack backend running on port ${PORT}`);
});
