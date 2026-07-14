const BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

async function jsonFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw Object.assign(new Error(data.error || "Request failed"), { data });
  }
  return data;
}

import type { AccessRequest, AuditEntry, Customer, Session, User } from "./types";

export const api = {
  getUsers: () => jsonFetch<User[]>("/api/users"),
  getAccessRequests: () => jsonFetch<AccessRequest[]>("/api/access-requests"),
  createAccessRequest: (requesterId: number, tableName: string, reason: string) =>
    jsonFetch<AccessRequest>("/api/access-requests", {
      method: "POST",
      body: JSON.stringify({ requesterId, tableName, reason }),
    }),
  approveRequest: (id: number, managerId: number, ttlSeconds?: number) =>
    jsonFetch<Session>(`/api/access-requests/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ managerId, ttlSeconds }),
    }),
  denyRequest: (id: number, managerId: number) =>
    jsonFetch<{ ok: true }>(`/api/access-requests/${id}/deny`, {
      method: "POST",
      body: JSON.stringify({ managerId }),
    }),
  createEmergencyAccess: (requesterId: number, tableName: string, reason: string) =>
    jsonFetch<Session>("/api/access-requests/emergency", {
      method: "POST",
      body: JSON.stringify({ requesterId, tableName, reason }),
    }),
  reviewSession: (sessionId: number, securityId: number, notes?: string) =>
    jsonFetch<{ ok: true }>(`/api/sessions/${sessionId}/review`, {
      method: "POST",
      body: JSON.stringify({ securityId, notes }),
    }),
  getSessions: () => jsonFetch<Session[]>("/api/sessions"),
  getCustomers: (sessionId: number, limit = 10) =>
    jsonFetch<Customer[]>(`/api/customers?sessionId=${sessionId}&limit=${limit}`),
  bulkExport: (sessionId: number, count: number, simulateOffHours?: boolean) =>
    jsonFetch<Customer[]>("/api/customers/bulk-export", {
      method: "POST",
      body: JSON.stringify({ sessionId, count, simulateOffHours }),
    }),
  getAuditLog: () => jsonFetch<{ entries: AuditEntry[]; verified: boolean }>("/api/audit-log"),
};
