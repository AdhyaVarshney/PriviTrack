import type { AuditEntry } from "../types";

interface Props {
  entries: AuditEntry[];
  verified: boolean;
}

const STATUS_STYLES: Record<string, string> = {
  REQUEST_FROZEN: "bg-brand-gold/10 text-brand-gold border-brand-gold/20",
  REQUEST_APPROVED: "bg-brand-emerald/10 text-brand-emerald border-brand-emerald/20",
  REQUEST_DENIED: "bg-brand-rose/10 text-brand-rose border-brand-rose/20",
  SESSION_KILLED: "bg-brand-rose/10 text-brand-rose border-brand-rose/20",
  ANOMALY_DETECTED_DECOY_SERVED: "bg-brand-rose/10 text-brand-rose border-brand-rose/20",
  BREAK_GLASS_ACCESS: "bg-brand-gold/10 text-brand-gold border-brand-gold/20",
  REVIEW_COMPLETED: "bg-brand-cyan/10 text-brand-cyan border-brand-cyan/20",
};

export default function AuditLog({ entries, verified }: Props) {
  const rows = [...entries].reverse();
  return (
    <div className="panel overflow-hidden">
      <div className="panel-header px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-brand-emerald" />
          <h2 className="text-xs font-bold tracking-widest text-white uppercase">Immutable Transaction Ledger</h2>
        </div>
        <span
          className={`text-[9px] font-mono tracking-wider flex items-center gap-1 ${
            verified ? "text-brand-cyan" : "text-brand-rose"
          }`}
        >
          <i className="fa-solid fa-key" />
          INTEGRITY_CHAIN: {verified ? "VERIFIED" : "BROKEN"}
        </span>
      </div>
      <div className="overflow-x-auto max-h-80 overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-brand-darker/30 text-[10px] uppercase tracking-wider text-brand-muted border-b border-brand-border font-display sticky top-0">
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3 font-display">Hash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border/50 text-xs">
            {rows.map((e) => (
              <tr key={e.id} className="hover:bg-brand-darker/20 transition-colors">
                <td className="px-4 py-3 text-brand-muted font-mono whitespace-nowrap">{new Date(e.ts).toLocaleTimeString()}</td>
                <td className="px-4 py-3 text-white">{e.actor}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold border font-mono ${STATUS_STYLES[e.event_type] ?? "bg-white/5 text-brand-text border-white/10"}`}>
                    {e.event_type}
                  </span>
                </td>
                <td className="px-4 py-3 text-brand-cyan/70 font-mono truncate max-w-[140px]">{e.hash.slice(0, 16)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length === 0 && <p className="text-brand-muted text-sm px-4 py-6 text-center">No activity yet.</p>}
      </div>
    </div>
  );
}
