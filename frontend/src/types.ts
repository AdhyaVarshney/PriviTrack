export interface User {
  id: number;
  name: string;
  role: "admin" | "manager" | "security";
  department: string;
  baseline_avg_records: number;
}

export interface AccessRequest {
  id: number;
  requester_id: number;
  table_name: string;
  reason: string;
  status: "frozen" | "approved" | "denied";
  access_type: "normal" | "emergency";
  created_at: string;
  approved_by: number | null;
  approved_at: string | null;
  ttl_expires_at: string | null;
}

export interface Session {
  id: number;
  request_id: number;
  user_id: number;
  status: "active" | "killed" | "expired";
  access_type: "normal" | "emergency";
  started_at: string;
  records_accessed: number;
  killed_reason: string | null;
  decoy_served: 0 | 1;
  flagged_for_review: 0 | 1;
  ttl_expires_at: string;
}

export interface Customer {
  id: number;
  name: string;
  account_number: string;
  card_number_masked: string;
  balance: number;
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

export interface SecurityAlert {
  sessionId: number;
  userId: number;
  userName: string;
  reason: string;
}
