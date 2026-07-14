import type { Session } from "../types";

interface Props {
  sessions: Session[];
}

// A lightweight bar readout of recent session volume — real data, not decoration.
export default function Sparkline({ sessions }: Props) {
  const recent = [...sessions].sort((a, b) => a.id - b.id).slice(-14);
  const max = Math.max(1, ...recent.map((s) => s.records_accessed));

  if (recent.length === 0) {
    return <p className="text-[10px] text-brand-muted">No traffic yet.</p>;
  }

  return (
    <div className="flex items-end gap-1 h-14 pt-2">
      {recent.map((s) => {
        const heightPct = Math.max(8, Math.round((s.records_accessed / max) * 100));
        const flagged = s.status === "killed";
        return (
          <div
            key={s.id}
            title={`Session #${s.id}: ${s.records_accessed} records`}
            className={`flex-grow rounded-sm transition-all duration-300 ${
              flagged ? "bg-brand-rose animate-pulse" : "bg-brand-cyan/40"
            }`}
            style={{ height: `${heightPct}%` }}
          />
        );
      })}
    </div>
  );
}
