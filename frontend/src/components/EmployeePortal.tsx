import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { socket } from "../socket";
import { useToast } from "./Toast";
import type { AccessRequest, Customer, Session, User } from "../types";
import Stamp from "./Stamp";

interface Props {
  users: User[];
  currentUser: User | null;
  onUserChange: (id: number) => void;
}

type Phase = "idle" | "frozen" | "approved" | "denied" | "killed";

export default function EmployeePortal({ users, currentUser, onUserChange }: Props) {
  const { showToast } = useToast();
  const [reason, setReason] = useState("Investigating a customer complaint ticket #4471");
  const [request, setRequest] = useState<AccessRequest | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [records, setRecords] = useState<Customer[]>([]);
  const [killReason, setKillReason] = useState<string>("");
  const [exportMessage, setExportMessage] = useState<string>("");
  const [exportCount, setExportCount] = useState(60);
  const [simulateOffHours, setSimulateOffHours] = useState(false);
  const [busy, setBusy] = useState(false);
  const [simStatus, setSimStatus] = useState("");

  const admins = users.filter((u) => u.role === "admin");

  // Refs mirror the latest request/session so socket callbacks can read current
  // values without setState-inside-updater side effects (which React disallows).
  const requestRef = useRef(request);
  const sessionRef = useRef(session);
  useEffect(() => {
    requestRef.current = request;
  }, [request]);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    function onApproved(payload: { requestId: number; session: Session }) {
      if (!requestRef.current || requestRef.current.id !== payload.requestId) return;
      setRequest((r) => (r ? { ...r, status: "approved" } : r));
      setSession(payload.session);
      setPhase("approved");
      showToast(`Authorization released — session #${payload.session.id} active.`);
    }
    function onDenied(payload: { requestId: number }) {
      if (!requestRef.current || requestRef.current.id !== payload.requestId) return;
      setRequest((r) => (r ? { ...r, status: "denied" } : r));
      setPhase("denied");
      showToast("Access request rejected by security.");
    }
    function onKilled(payload: { sessionId: number; reason: string }) {
      if (!sessionRef.current || sessionRef.current.id !== payload.sessionId) return;
      setSession((s) => (s ? { ...s, status: "killed" } : s));
      setExportMessage("");
      setSimStatus("");
      setPhase("killed");
      setKillReason(payload.reason);
      showToast("Session terminated — flagged as insider threat.");
    }
    socket.on("request-approved", onApproved);
    socket.on("request-denied", onDenied);
    socket.on("session-killed", onKilled);
    return () => {
      socket.off("request-approved", onApproved);
      socket.off("request-denied", onDenied);
      socket.off("session-killed", onKilled);
    };
  }, [showToast]);

  async function submitRequest() {
    if (!currentUser) return;
    setBusy(true);
    try {
      const req = await api.createAccessRequest(currentUser.id, "customers (Credit Card Details)", reason);
      setRequest(req);
      setSession(null);
      setRecords([]);
      setKillReason("");
      setPhase("frozen");
      showToast("Request queued in the Zero-Trust execution pool.");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmergencyOverride() {
    if (!currentUser) return;
    setBusy(true);
    try {
      const newSession = await api.createEmergencyAccess(
        currentUser.id,
        "customers (Credit Card Details)",
        reason
      );
      setSession(newSession);
      setRecords([]);
      setKillReason("");
      setPhase("approved");
      showToast("Break-glass override triggered — SOC has been alerted.");
    } finally {
      setBusy(false);
    }
  }

  async function viewRecords() {
    if (!session) return;
    setBusy(true);
    try {
      const rows = await api.getCustomers(session.id, 10);
      setRecords(rows);
      setExportMessage("");
    } catch (e: any) {
      setKillReason(e.data?.error ?? "Request blocked.");
      setPhase("killed");
    } finally {
      setBusy(false);
    }
  }

  async function bulkExport() {
    if (!session) return;
    setBusy(true);
    try {
      const rows = await api.bulkExport(session.id, exportCount, simulateOffHours);
      setRecords(rows);
      setExportMessage(`Exported ${rows.length} records successfully.`);
    } catch (e: any) {
      setKillReason(e.data?.reason ?? e.message);
      setPhase("killed");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setRequest(null);
    setSession(null);
    setPhase("idle");
    setRecords([]);
    setKillReason("");
    setExportMessage("");
    setSimStatus("");
  }

  function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Runs the entire rogue-admin story end-to-end for a punchy live demo —
  // no manual clicking through each step. Uses a real manager account to
  // auto-approve so the exact same backend logic fires as the manual flow.
  async function runAttackSimulation() {
    if (!currentUser) return;
    const manager = users.find((u) => u.role === "manager");
    if (!manager) return;

    setBusy(true);
    setRecords([]);
    setKillReason("");
    setExportMessage("");
    try {
      setSimStatus("Submitting query request...");
      const req = await api.createAccessRequest(
        currentUser.id,
        "customers (Credit Card Details)",
        "Routine account lookup"
      );
      setRequest(req);
      setPhase("frozen");
      await sleep(1300);

      setSimStatus("Manager reviewing and approving...");
      const newSession = await api.approveRequest(req.id, manager.id, 300);
      setSession(newSession);
      setPhase("approved");
      showToast("Simulation: authorization released.");
      await sleep(1300);

      setSimStatus("Attempting bulk export of 300 records...");
      await sleep(1000);
      const rows = await api.bulkExport(newSession.id, 300, true);
      setRecords(rows);
      setExportMessage(`Exported ${rows.length} records successfully.`);
      setSimStatus("Export looked successful. Watch the Control Room...");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 animate-fade-in">
      <div className="panel p-8">
        <h3 className="text-sm font-bold tracking-widest text-white uppercase mb-5">Core Vault Terminal Profile</h3>
        <label className="block text-xs text-brand-muted uppercase tracking-wider font-bold mb-2">
          Select Active Credential
        </label>
        <select
          className="w-full bg-brand-darker border border-brand-border text-sm text-white rounded-lg px-5 py-4 focus:outline-none focus:border-brand-gold transition-colors"
          value={currentUser?.id ?? ""}
          onChange={(e) => onUserChange(Number(e.target.value))}
        >
          {admins.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} — {u.department} · baseline {u.baseline_avg_records}/session
            </option>
          ))}
        </select>
      </div>

      {simStatus && (
        <div className="panel p-5 flex items-center gap-3 border-brand-cyan/30">
          <i className="fa-solid fa-circle-notch fa-spin text-brand-cyan" />
          <span className="text-sm font-display text-brand-cyan">{simStatus}</span>
        </div>
      )}

      {phase === "idle" && (
        <div className="panel overflow-hidden border-brand-rose/30">
          <div className="panel-header px-8 py-5 flex justify-between items-center">
            <h2 className="text-sm font-bold tracking-widest text-white uppercase flex items-center gap-2">
              <i className="fa-solid fa-clapperboard text-brand-rose" />
              Live Attack Simulation
            </h2>
            <span className="text-xs bg-brand-rose/10 border border-brand-rose/20 text-brand-rose px-3 py-1 rounded font-display font-bold">
              DEMO
            </span>
          </div>
          <div className="p-8 space-y-5">
            <p className="text-sm text-brand-muted leading-relaxed">
              Runs the full rogue-admin story end-to-end — request, approval, bulk export attempt, and detection —
              so you can watch PriviTrack catch it live without clicking through each step.
            </p>
            <button
              disabled={busy}
              onClick={runAttackSimulation}
              className="w-full px-5 py-4 bg-brand-rose/10 hover:bg-brand-rose/20 text-rose-300 rounded-lg text-sm font-bold border border-brand-rose/40 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <i className="fa-solid fa-play" />
              Run Attack Simulation
            </button>
          </div>
        </div>
      )}

      {phase === "idle" && (
        <div className="panel overflow-hidden">
          <div className="panel-header px-8 py-5 flex justify-between items-center">
            <h2 className="text-sm font-bold tracking-widest text-white uppercase">Create Vault Transaction</h2>
            <span className="text-xs bg-brand-gold/10 border border-brand-gold/20 text-brand-gold px-3 py-1 rounded font-display font-bold">
              ZERO-TRUST ENFORCED
            </span>
          </div>
          <div className="p-8 space-y-7">
            <div className="p-5 bg-brand-darker/50 border border-brand-border rounded-lg space-y-2 text-sm">
              <p className="text-brand-text">
                Target: <strong className="text-brand-cyan font-display">customers</strong> (credit card details)
              </p>
              <p className="text-brand-muted leading-relaxed">
                Direct access to this table is frozen. Supply a valid justification before the query can execute.
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-brand-muted uppercase tracking-wider font-bold">Justification</label>
              <textarea
                className="w-full bg-brand-darker border border-brand-border text-sm text-white rounded-lg p-5 focus:outline-none focus:border-brand-gold transition-colors"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                disabled={busy}
                onClick={submitRequest}
                className="flex-1 px-5 py-4 bg-brand-gold hover:bg-brand-gold-hover text-brand-darker rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
              >
                <i className="fa-solid fa-key" />
                Submit Authorization Request
              </button>
              <button
                disabled={busy}
                onClick={submitEmergencyOverride}
                className="px-5 py-4 bg-brand-dark hover:bg-brand-card-hover text-brand-gold rounded-lg text-sm font-bold border border-brand-gold/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                title="Skip manager approval for a genuine emergency. Session is auto-flagged for mandatory security review."
              >
                <i className="fa-solid fa-triangle-exclamation" />
                Break-Glass Override
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "frozen" && (
        <div className="panel p-10 text-center space-y-4">
          <span className="led led-gold led-blink mx-auto" />
          <h2 className="font-display text-xl font-semibold text-brand-gold tracking-wide">
            REQUEST #{request?.id} — FROZEN IN EXECUTION POOL
          </h2>
          <p className="text-sm text-brand-muted max-w-md mx-auto">
            SOC controllers have been pinged for manual verification. Nothing executes until they act.
          </p>
        </div>
      )}

      {phase === "denied" && (
        <div className="panel p-10 text-center space-y-5">
          <Stamp text="Access Denied" variant="red" size="lg" />
          <div>
            <button onClick={reset} className="text-xs font-display uppercase tracking-wide text-brand-muted hover:text-white underline underline-offset-4">
              Start a new request
            </button>
          </div>
        </div>
      )}

      {phase === "approved" && (
        <div className="panel overflow-hidden">
          <div className="panel-header px-8 py-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Stamp text="Clearance Granted" variant="brass" />
              <span className="font-display text-sm text-brand-muted">SESSION #{session?.id}</span>
            </div>
          </div>
          <div className="p-8 space-y-5">
            {session?.access_type === "emergency" && (
              <p className="text-sm text-brand-gold bg-brand-gold/10 border border-brand-gold/30 rounded-lg px-4 py-3 flex items-center gap-2">
                <i className="fa-solid fa-triangle-exclamation" />
                BREAK-GLASS — manager approval bypassed. Auto-flagged for mandatory post-hoc review.
              </p>
            )}
            <p className="text-sm text-brand-muted font-display">
              Time-boxed access. Auto-revokes at {session && new Date(session.ttl_expires_at).toLocaleTimeString()}.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-brand-border">
              <button
                disabled={busy}
                onClick={viewRecords}
                className="bg-brand-dark hover:bg-brand-card-hover border border-brand-border px-5 py-3 rounded-lg text-sm font-display flex items-center gap-2"
              >
                <i className="fa-solid fa-eye" />
                View 10 Records
              </button>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={exportCount}
                  onChange={(e) => setExportCount(Number(e.target.value))}
                  className="w-24 bg-brand-darker border border-brand-border rounded-lg px-3 py-3 text-sm font-mono text-white"
                />
                <button
                  disabled={busy}
                  onClick={bulkExport}
                  className="bg-brand-rose/10 hover:bg-brand-rose/20 border border-brand-rose/40 px-5 py-3 rounded-lg text-sm font-display text-rose-300 flex items-center gap-2"
                >
                  <i className="fa-solid fa-file-export" />
                  Bulk Export
                </button>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-brand-muted font-display">
                <input type="checkbox" checked={simulateOffHours} onChange={(e) => setSimulateOffHours(e.target.checked)} />
                simulate off-hours (demo)
              </label>
            </div>
            {exportMessage && (
              <p className="text-sm text-brand-emerald font-display flex items-center gap-1.5">
                <i className="fa-solid fa-circle-check" /> {exportMessage}
              </p>
            )}
            {records.length > 0 && (
              <div className="overflow-x-auto mt-2 bg-brand-darker/40 border border-brand-border rounded-lg p-4">
                <table className="w-full text-sm text-left">
                  <thead className="text-brand-muted">
                    <tr>
                      <th className="py-1 pr-3">Name</th>
                      <th className="py-1 pr-3">Account</th>
                      <th className="py-1 pr-3">Card</th>
                      <th className="py-1 pr-3">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {records.map((c) => (
                      <tr key={c.id} className="border-t border-brand-border/60 text-brand-text">
                        <td className="py-1 pr-3">{c.name}</td>
                        <td className="py-1 pr-3">{c.account_number}</td>
                        <td className="py-1 pr-3">{c.card_number_masked}</td>
                        <td className="py-1 pr-3">₹{c.balance.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {phase === "killed" && (
        <div className="panel p-10 text-center space-y-5">
          <Stamp text="Session Terminated" variant="red" size="lg" />
          <p className="text-sm text-rose-300 font-display max-w-lg mx-auto">{killReason}</p>
          <button onClick={reset} className="text-xs font-display uppercase tracking-wide text-brand-muted hover:text-white underline underline-offset-4">
            Start a new request
          </button>
        </div>
      )}
    </div>
  );
}
