import type { Session, User } from "../types";

interface Props {
  sessions: Session[];
  users: User[];
}

function ledClass(status: Session["status"]) {
  if (status === "active") return "led-cyan led-blink";
  if (status === "killed") return "led-rose led-blink";
  return "led-dim";
}

function userName(users: User[], id: number) {
  return users.find((u) => u.id === id)?.name ?? `user#${id}`;
}

export default function Timeline({ sessions, users }: Props) {
  if (sessions.length === 0) {
    return <p className="text-sm text-brand-muted font-display">No sessions on record.</p>;
  }
  return (
    <div className="space-y-1.5 font-display">
      {sessions.map((s) => (
        <div
          key={s.id}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 border transition-all ${
            s.status === "killed"
              ? "bg-brand-rose/5 border-brand-rose/30"
              : s.status === "active"
              ? "bg-brand-cyan/5 border-brand-cyan/20"
              : "bg-brand-darker/40 border-brand-border"
          }`}
        >
          <span className={`led ${ledClass(s.status)}`} />
          <div className="flex-1 min-w-0">
            <div className="text-sm text-white truncate">
              SESSION #{s.id} — {userName(users, s.user_id)}
              {s.access_type === "emergency" && (
                <span className="ml-2 text-[10px] text-brand-gold uppercase">break-glass</span>
              )}
            </div>
            <div className="text-[11px] text-brand-muted truncate">
              {s.records_accessed} records accessed
              {s.decoy_served ? " (decoy data served)" : ""}
              {s.killed_reason ? ` — ${s.killed_reason}` : ""}
            </div>
          </div>
          <span className="text-[10px] uppercase tracking-widest text-brand-muted shrink-0">{s.status}</span>
        </div>
      ))}
    </div>
  );
}
