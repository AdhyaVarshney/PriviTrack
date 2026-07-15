# PriviTrack

**A Zero-Trust insider threat defense layer for banking privileged access.**

Built for **FinSpark 2026** (Bank of Maharashtra) — Track 1: *Privileged Access Misuse & Insider Threat Detection*.

**Live demo:** [privitrack.vercel.app](https://privitrack.vercel.app) — no setup needed, open it directly.
*(Backend runs on a free-tier host and sleeps when idle — if it feels slow on first load, give it ~30-60s to wake up.)*

## The problem

Banks grant IT admins and staff privileged (high-level) access to sensitive databases — customer records, credit card details, KYC data. Legacy systems cannot tell a legitimate query from a malicious internal data-theft attempt in real time. Once an insider decides to misuse their access, traditional firewalls don't stop them — the theft is usually only discovered days or weeks later during a manual audit, by which point the data is already gone.

## What PriviTrack does

PriviTrack sits between staff and the sensitive database as a gatekeeper, working in two stages:

**1. Just-In-Time Dual Authorization**
Any query against a sensitive table is frozen the moment it's submitted. It cannot execute until a manager reviews and approves it from the Security Control Room — in real time, no polling, no refresh.

**2. Adaptive Anomaly Detection**
Once access is granted, PriviTrack keeps watching. Each admin has their own personal baseline (e.g. "this person normally touches ~8 records a session"). If a session's behavior deviates sharply from *that person's own pattern* — a sudden bulk export, an off-hours query — it's flagged. Instead of hard-blocking instantly, the flagged session is quietly served **fabricated decoy data** (so the rogue session appears to succeed while no real customer data ever leaves the bank) and is terminated moments later, with security alerted the instant the anomaly fires.

### Supporting features

- **Break-glass emergency access** — bypasses manager approval for genuine emergencies, but the session is short-lived and auto-flagged for mandatory post-hoc review.
- **Tamper-evident audit trail** — every decision (frozen, approved, denied, anomaly, break-glass, review) is written to a hash-chained ledger; any tampering breaks the chain and is instantly detectable.
- **Auto-expiring access** — every granted session, including break-glass, revokes itself automatically after a TTL — no standing access is ever left open.
- **Live Security Control Room** — real-time threat level, session telemetry, pending approvals, and pending reviews, all driven by live data.

## How it works (architecture)

```
┌─────────────────────┐        ┌──────────────────────┐
│   Employee Terminal  │◄──────►│                       │
│  (submit/query data) │        │   Node.js + Express   │
└─────────────────────┘  REST  │      backend server    │
                          + WS  │   (localhost:4000)     │
┌─────────────────────┐        │                       │
│  SOC Control Room    │◄──────►│  - Risk scoring        │
│ (approve/monitor/kill)│        │  - Session management  │
└─────────────────────┘        │  - Hash-chained audit  │
                                │  - SQLite (in-memory)  │
                                └──────────────────────┘
```

- **Frontend** (`/frontend`) — React + TypeScript + Vite + Tailwind CSS. Two views: Employee Terminal and SOC Control Room, kept in sync live via Socket.io.
- **Backend** (`/backend`) — Node.js + Express + TypeScript. Holds all the decision logic (freeze/approve, risk scoring, decoy serving, session kill, audit logging) and a SQLite database (Node's built-in `node:sqlite`, in-memory — no separate database install required) seeded with fake bank data for the demo (500 fake customers, 4 fake staff members).
- **Real-time sync** — Socket.io pushes events (new request, approval, security alert, break-glass, review) to both screens instantly, no polling.

This is a working prototype: every action in the UI is a real API call and a real decision made by the backend — nothing is mocked or randomly generated in the frontend. Only the underlying bank data itself is fake/seeded, since this isn't connected to a real bank's systems.

## Running it locally

**Backend:**
```bash
cd backend
npm install
npm run dev
# runs on http://localhost:4000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
# runs on http://localhost:5173
```

Open `http://localhost:5173` — use the "Employee Terminal" tab to submit/misuse access, and the "SOC Control Room" tab (ideally in a second window) to approve requests and watch the live detection happen.

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Socket.io-client
- **Backend:** Node.js, Express, TypeScript, Socket.io, `node:sqlite`
- **Design:** Space Grotesk + Inter + JetBrains Mono, custom "vault terminal" visual identity

## Team

**Team OnlyMe**

- Adhya Varshney — solo builder
