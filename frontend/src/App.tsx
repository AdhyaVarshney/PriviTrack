import { useEffect, useState } from "react";
import { api } from "../src/api";
import type { SecurityAlert, User } from "./types";
import EmployeePortal from "./components/EmployeePortal";
import SecurityDashboard from "./components/SecurityDashboard";
import { ToastProvider } from "./components/Toast";
import { socket } from "./socket";
import { playAlarmSound } from "./lib/alarm";
import Logo from "./components/Logo";

type View = "employee" | "security";

function App() {
  const [view, setView] = useState<View>("employee");
  const [users, setUsers] = useState<User[]>([]);
  const [employeeUserId, setEmployeeUserId] = useState<number | null>(null);
  const [staffUserId, setStaffUserId] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    api.getUsers().then((u) => {
      setUsers(u);
      setEmployeeUserId(u.find((x) => x.role === "admin")?.id ?? null);
      setStaffUserId(u.find((x) => x.role === "manager")?.id ?? null);
    });
  }, []);

  useEffect(() => {
    function onSecurityAlert(_payload: SecurityAlert) {
      playAlarmSound();
      setFlash(true);
      setTimeout(() => setFlash(false), 700);
    }
    socket.on("security-alert", onSecurityAlert);
    return () => {
      socket.off("security-alert", onSecurityAlert);
    };
  }, []);

  const employeeUser = users.find((u) => u.id === employeeUserId) ?? null;
  const staffUser = users.find((u) => u.id === staffUserId) ?? null;

  return (
    <ToastProvider>
      {flash && (
        <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center bg-brand-rose/30 animate-flash-alert">
          <div className="font-display text-3xl md:text-5xl font-bold text-white tracking-widest text-center px-6"
               style={{ textShadow: "0 0 24px rgba(244,63,94,0.9)" }}>
            🚨 THREAT CONTAINED
          </div>
        </div>
      )}
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-brand-border bg-brand-darker/90 backdrop-blur-md px-6 py-4 sticky top-0 z-40">
          <div className="max-w-[1500px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-brand-gold/10 border border-brand-gold/30 rounded-lg flex items-center justify-center">
                <Logo size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-white">
                    Privi<span className="text-brand-gold">Track</span>
                  </h1>
                  <span className="text-[10px] bg-brand-dark border border-brand-border text-brand-cyan px-1.5 py-0.5 rounded font-display font-medium tracking-wider">
                    SEC-LAYER v1.2
                  </span>
                </div>
                <p className="text-[11px] text-brand-muted font-medium uppercase tracking-wider">
                  Bank of Maharashtra · Zero-Trust Governance
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex bg-brand-dark border border-brand-border rounded-lg p-1">
                <button
                  onClick={() => setView("employee")}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all duration-150 flex items-center gap-2 ${
                    view === "employee" ? "bg-brand-gold text-brand-darker shadow-md" : "text-brand-muted hover:text-white"
                  }`}
                >
                  <i className="fa-solid fa-user-shield" />
                  Employee Terminal
                </button>
                <button
                  onClick={() => setView("security")}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all duration-150 flex items-center gap-2 ${
                    view === "security" ? "bg-brand-gold text-brand-darker shadow-md" : "text-brand-muted hover:text-white"
                  }`}
                >
                  <i className="fa-solid fa-tower-observation" />
                  SOC Control Room
                </button>
              </div>
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-brand-cyan/20 bg-brand-cyan/5 text-brand-cyan text-xs font-semibold">
                <span className="h-2 w-2 rounded-full bg-brand-cyan animate-pulse" />
                LIVE GATEWAY
              </div>
            </div>
          </div>
        </header>

        <main className="flex-grow max-w-[1500px] w-full mx-auto px-4 py-8">
          {view === "employee" ? (
            <EmployeePortal users={users} currentUser={employeeUser} onUserChange={setEmployeeUserId} />
          ) : (
            <SecurityDashboard users={users} currentUser={staffUser} onUserChange={setStaffUserId} />
          )}
        </main>

        <footer className="border-t border-brand-border/60 bg-brand-darker/80 px-8 py-5 text-center text-xs text-brand-muted">
          <div className="max-w-[1500px] mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
            <span>© 2026 PriviTrack Security Platform · Bank of Maharashtra FinSpark Proposal</span>
            <span className="font-display text-[9px] tracking-widest text-brand-cyan/50">TAMPER-EVIDENT LEDGER ACTIVE</span>
          </div>
        </footer>
      </div>
    </ToastProvider>
  );
}

export default App;
