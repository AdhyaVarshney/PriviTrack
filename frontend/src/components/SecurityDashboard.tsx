import { useEffect, useState } from "react";
import { api } from "../api";
import { socket } from "../socket";
import { useToast } from "./Toast";
import type { AccessRequest, AuditEntry, SecurityAlert, Session, User } from "../types";
import Timeline from "./Timeline";
import AuditLog from "./AuditLog";
import Sparkline from "./Sparkline";

interface Props {
  users: User[];
  currentUser: User | null;
  onUserChange: (id: number) => void;
}

function userName(users: User[], id: number) {
  return users.find((u) => u.id === id)?.name ?? `user#${id}`;
}

export default function SecurityDashboard({ users, currentUser, onUserChange }: Props) {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [verified, setVerified] = useState(true);
  const [alert, setAlert] = useState<SecurityAlert | null>(null);
  const [emergencyNotice, setEmergencyNotice] = useState<SecurityAlert | null>(null);

  const staff = users.filter((u) => u.role === "manager" || u.role === "security");

  async function refreshAll() {
    const [reqs, sess, audit] = await Promise.all([
      api.getAccessRequests(),
      api.getSessions(),
      api.getAuditLog(),
    ]);
    setRequests(reqs);
    setSessions(sess);
    setAuditEntries(audit.entries);
    setVerified(audit.verified);
  }

  useEffect(() => {
    socket.emit("join-security");
    refreshAll();

    function onNewRequest(req: AccessRequest) {
      setRequests((r) => [req, ...r]);
      showToast(`New request queued from ${userName(users, req.requester_id)}.`);
    }
    function onApproved() {
      refreshAll();
    }
    function onDenied() {
      refreshAll();
    }
    function onAlert(payload: SecurityAlert) {
      setAlert(payload);
      refreshAll();
      showToast(`Insider threat contained — session #${payload.sessionId}.`);
      setTimeout(() => setAlert((a) => (a?.sessionId === payload.sessionId ? null : a)), 8000);
    }
    function onAuditEntry(entry: AuditEntry) {
      setAuditEntries((prev) => (prev.some((e) => e.id === entry.id) ? prev : [...prev, entry]));
    }
    function onEmergency(payload: SecurityAlert) {
      setEmergencyNotice(payload);
      refreshAll();
      showToast(`Break-glass override used — session #${payload.sessionId}.`);
      setTimeout(() => setEmergencyNotice((a) => (a?.sessionId === payload.sessionId ? null : a)), 8000);
    }
    function onReviewCompleted() {
      refreshAll();
    }

    socket.on("new-request", onNewRequest);
    socket.on("request-approved", onApproved);
    socket.on("request-denied", onDenied);
    socket.on("security-alert", onAlert);
    socket.on("audit-entry", onAuditEntry);
    socket.on("emergency-access", onEmergency);
    socket.on("review-completed", onReviewCompleted);

    return () => {
      socket.off("new-request", onNewRequest);
      socket.off("request-approved", onApproved);
      socket.off("request-denied", onDenied);
      socket.off("security-alert", onAlert);
      socket.off("audit-entry", onAuditEntry);
      socket.off("emergency-access", onEmergency);
      socket.off("review-completed", onReviewCompleted);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users]);

  async function approve(id: number) {
    if (!currentUser) return;
    await api.approveRequest(id, currentUser.id, 300);
    showToast("Authorization released.");
    refreshAll();
  }

  async function deny(id: number) {
    if (!currentUser) return;
    await api.denyRequest(id, currentUser.id);
    showToast("Access request rejected.");
    refreshAll();
  }

  async function markReviewed(sessionId: number) {
    if (!currentUser) return;
    await api.reviewSession(sessionId, currentUser.id, "Reviewed via dashboard");
    showToast(`Session #${sessionId} cleared from review queue.`);
    refreshAll();
  }

  const pending = requests.filter((r) => r.status === "frozen");
  const needsReview = sessions.filter((s) => s.flagged_for_review === 1);
  const activeCount = sessions.filter((s) => s.status === "active").length;
  const killedCount = sessions.filter((s) => s.status === "killed").length;
  const threatLevel = alert ? "CRITICAL" : emergencyNotice || killedCount > 0 ? "ELEVATED" : "NORMAL";
  const lastKilled = [...sessions].reverse().find((s) => s.status === "killed");

  return (
    <div className="space-y-8">
      {alert && (
        <div className="panel overflow-hidden border-brand-rose/40">
          <div className="flex items-center gap-4 p-5">
            <span className="led led-rose led-blink" />
            <div className="font-display">
              <div className="text-base font-semibold text-brand-rose">INSIDER THREAT — SESSION #{alert.sessionId}</div>
              <div className="text-sm text-brand-muted">{alert.userName}: {alert.reason}</div>
            </div>
          </div>
        </div>
      )}

      {emergencyNotice && (
        <div className="panel overflow-hidden border-brand-gold/40">
          <div className="flex items-center gap-4 p-5">
            <span className="led led-gold led-blink" />
            <div className="font-display">
              <div className="text-base font-semibold text-brand-gold">BREAK-GLASS USED — SESSION #{emergencyNotice.sessionId}</div>
              <div className="text-sm text-brand-muted">{emergencyNotice.userName}: {emergencyNotice.reason}</div>
            </div>
          </div>
        </div>
      )}

      {/* Bento metrics row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="panel p-7 flex items-center justify-between">
          <div>
            <p className="text-xs text-brand-muted uppercase tracking-wider font-semibold">Threat Level</p>
            <h3 className={`text-2xl font-bold tracking-tight mt-2 ${threatLevel === "NORMAL" ? "text-brand-emerald" : "text-brand-gold animate-pulse"}`}>
              <i className="fa-solid fa-triangle-exclamation mr-2" />{threatLevel}
            </h3>
          </div>
        </div>
        <div className="panel p-7 flex items-center justify-between">
          <div>
            <p className="text-xs text-brand-muted uppercase tracking-wider font-semibold">Requests Evaluated</p>
            <h3 className="text-3xl font-bold tracking-tight text-white mt-2">{requests.length}</h3>
          </div>
          <div className="h-14 w-14 rounded-lg flex items-center justify-center border border-brand-cyan/20 bg-brand-cyan/5 text-brand-cyan text-lg">
            <i className="fa-solid fa-database" />
          </div>
        </div>
        <div className="panel p-7 flex items-center justify-between">
          <div>
            <p className="text-xs text-brand-muted uppercase tracking-wider font-semibold">Active Sessions</p>
            <h3 className="text-3xl font-bold tracking-tight text-brand-cyan mt-2">{activeCount}</h3>
          </div>
          <div className="h-14 w-14 rounded-lg flex items-center justify-center border border-brand-cyan/20 bg-brand-cyan/5 text-brand-cyan text-lg">
            <i className="fa-solid fa-fingerprint" />
          </div>
        </div>
        <div className="panel p-7 flex items-center justify-between">
          <div>
            <p className="text-xs text-brand-muted uppercase tracking-wider font-semibold">Sessions Terminated</p>
            <h3 className="text-3xl font-bold tracking-tight text-brand-rose mt-2">{killedCount}</h3>
          </div>
          <div className="h-14 w-14 rounded-lg flex items-center justify-center border border-brand-rose/20 bg-brand-rose/5 text-brand-rose text-lg">
            <i className="fa-solid fa-user-slash" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="panel p-6">
            <label className="block text-xs text-brand-muted uppercase tracking-wider font-bold mb-2">
              Control Room Operator
            </label>
            <select
              className="w-full bg-brand-darker border border-brand-border rounded-lg px-4 py-3 text-white text-sm"
              value={currentUser?.id ?? ""}
              onChange={(e) => onUserChange(Number(e.target.value))}
            >
              {staff.map((u) => (
                <option key={u.id} value={u.id}>{u.name} — {u.role} — {u.department}</option>
              ))}
            </select>
          </div>

          <div className="panel overflow-hidden">
            <div className="panel-header px-6 py-4 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-brand-gold animate-pulse" />
                <h2 className="text-xs font-bold tracking-widest text-white uppercase">Pending Authorizations ({pending.length})</h2>
              </div>
            </div>
            <div className="p-5">
              {pending.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-brand-border rounded-xl">
                  <i className="fa-solid fa-circle-check text-brand-muted/30 text-3xl mb-3" />
                  <p className="text-white text-sm font-semibold">No Pending Intercepts</p>
                  <p className="text-xs text-brand-muted mt-1">All transaction gates are clean.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pending.map((r) => (
                    <div key={r.id} className="p-4 rounded-xl border border-brand-border bg-brand-darker/30 flex flex-col md:flex-row justify-between gap-4">
                      <div className="space-y-1.5 max-w-xl">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold text-brand-cyan bg-brand-cyan/10 border border-brand-cyan/20 px-2 py-0.5 rounded">REQ-{r.id}</span>
                          <span className="text-xs font-bold text-white">{userName(users, r.requester_id)}</span>
                        </div>
                        <p className="text-xs text-brand-text">Target: <strong className="text-brand-cyan">{r.table_name}</strong></p>
                        <p className="text-xs italic text-brand-muted">"{r.reason}"</p>
                      </div>
                      <div className="flex md:flex-col justify-end gap-2 items-stretch border-t md:border-t-0 border-brand-border pt-3 md:pt-0">
                        <button onClick={() => approve(r.id)} className="px-4 py-2 bg-brand-gold hover:bg-brand-gold-hover text-brand-darker rounded-lg text-xs font-bold flex items-center justify-center gap-1.5">
                          <i className="fa-solid fa-circle-check" />Release Token
                        </button>
                        <button onClick={() => deny(r.id)} className="px-4 py-2 bg-brand-dark hover:bg-brand-card-hover text-brand-rose rounded-lg text-xs font-semibold border border-brand-rose/20 flex items-center justify-center gap-1.5">
                          <i className="fa-solid fa-ban" />Deny Access
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <AuditLog entries={auditEntries} verified={verified} />
        </div>

        <div className="space-y-6">
          <div className="panel p-6">
            <h3 className="text-xs font-bold tracking-widest text-white uppercase mb-4">Command Center Agent</h3>
            <div className="space-y-4">
              {currentUser && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-brand-darker/40 border border-brand-border">
                  <div className="h-8 w-8 rounded-full bg-brand-gold/10 border border-brand-gold/30 flex items-center justify-center text-xs font-bold text-brand-gold">
                    {currentUser.name.split(" ").map((n) => n[0]).join("")}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">{currentUser.name}</p>
                    <p className="text-[10px] text-brand-muted">{currentUser.role} · {currentUser.department}</p>
                  </div>
                </div>
              )}
              <div className="border border-brand-border rounded-lg p-4 bg-brand-darker/20 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-brand-text font-semibold">Live Session Telemetry</span>
                  <span className="text-[10px] text-brand-cyan font-semibold">GATEWAY_OK</span>
                </div>
                <Sparkline sessions={sessions} />
                <p className="text-[10px] text-brand-muted leading-relaxed">
                  {lastKilled
                    ? `Volume spike triggered auto-containment for ${userName(users, lastKilled.user_id)}.`
                    : "Nominal query traffic across all active sessions."}
                </p>
              </div>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="panel-header px-6 py-4">
              <h2 className="text-xs font-bold tracking-widest text-white uppercase">Live Session Board</h2>
            </div>
            <div className="p-5">
              <Timeline sessions={sessions} users={users} />
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="panel-header px-6 py-4">
              <h2 className="text-xs font-bold tracking-widest text-white uppercase">Pending Review ({needsReview.length})</h2>
            </div>
            <div className="p-5 space-y-2">
              <p className="text-[10px] text-brand-muted mb-2">Break-glass overrides and confirmed anomalies require sign-off.</p>
              {needsReview.length === 0 && <p className="text-sm text-brand-muted">Nothing awaiting review.</p>}
              {needsReview.map((s) => (
                <div key={s.id} className="bg-brand-darker/30 border border-brand-border rounded-lg p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white">
                      #{s.id} — {userName(users, s.user_id)}{" "}
                      <span className="text-brand-gold text-[9px] uppercase">{s.access_type === "emergency" ? "break-glass" : "anomaly"}</span>
                    </div>
                    <div className="text-[10px] text-brand-muted truncate">
                      {s.killed_reason ?? `${s.records_accessed} records accessed`}
                    </div>
                  </div>
                  <button onClick={() => markReviewed(s.id)} className="bg-brand-cyan/10 text-brand-cyan hover:bg-brand-cyan/20 text-[10px] px-3 py-1.5 rounded-lg font-semibold shrink-0 border border-brand-cyan/20">
                    Mark Reviewed
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
