import { DatabaseSync } from "node:sqlite";

export const db = new DatabaseSync(":memory:");

db.exec(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'manager', 'security')),
    department TEXT NOT NULL,
    baseline_avg_records INTEGER NOT NULL DEFAULT 10
  );

  CREATE TABLE customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    card_number_masked TEXT NOT NULL,
    balance REAL NOT NULL
  );

  CREATE TABLE decoy_customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    card_number_masked TEXT NOT NULL,
    balance REAL NOT NULL
  );

  CREATE TABLE access_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL,
    table_name TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'frozen' CHECK (status IN ('frozen', 'approved', 'denied')),
    access_type TEXT NOT NULL DEFAULT 'normal' CHECK (access_type IN ('normal', 'emergency')),
    created_at TEXT NOT NULL,
    approved_by INTEGER,
    approved_at TEXT,
    ttl_expires_at TEXT
  );

  CREATE TABLE sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'killed', 'expired')),
    access_type TEXT NOT NULL DEFAULT 'normal' CHECK (access_type IN ('normal', 'emergency')),
    started_at TEXT NOT NULL,
    records_accessed INTEGER NOT NULL DEFAULT 0,
    killed_reason TEXT,
    decoy_served INTEGER NOT NULL DEFAULT 0,
    flagged_for_review INTEGER NOT NULL DEFAULT 0,
    ttl_expires_at TEXT NOT NULL
  );

  CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    event_type TEXT NOT NULL,
    actor TEXT NOT NULL,
    details TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );
`);

function seedUsers() {
  const insert = db.prepare(
    "INSERT INTO users (name, role, department, baseline_avg_records) VALUES (?, ?, ?, ?)"
  );
  // baseline_avg_records = this person's normal records-per-session, learned from
  // (simulated) historical activity. Used by the risk engine to judge deviation
  // from *their own* pattern rather than one fixed number for everybody.
  insert.run("Rohan Mehta", "admin", "IT Operations", 8);
  insert.run("Priya Sharma", "admin", "Database Administration", 25);
  insert.run("Vikram Nair", "manager", "IT Operations", 10);
  insert.run("Anjali Desai", "security", "Security Operations Center", 10);
}

function seedCustomers() {
  const insert = db.prepare(
    "INSERT INTO customers (name, account_number, card_number_masked, balance) VALUES (?, ?, ?, ?)"
  );
  const firstNames = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Krishna",
    "Ishaan", "Kabir", "Ananya", "Diya", "Saanvi", "Myra", "Aadhya", "Kiara",
    "Riya", "Ira", "Anika", "Navya"
  ];
  const lastNames = [
    "Sharma", "Verma", "Gupta", "Iyer", "Reddy", "Nair", "Joshi", "Kulkarni",
    "Rao", "Menon", "Kapoor", "Malhotra", "Chauhan", "Bhatt", "Pillai"
  ];
  for (let i = 0; i < 500; i++) {
    const name = `${firstNames[i % firstNames.length]} ${lastNames[(i * 7) % lastNames.length]}`;
    const account = `BOM${(100000000 + i).toString()}`;
    const card = `4590 **** **** ${(1000 + i).toString().slice(-4)}`;
    const balance = Math.round((5000 + Math.random() * 495000) * 100) / 100;
    insert.run(name, account, card, balance);
  }
}

// Decoy records look identical in shape to real customer data but are entirely
// fabricated. Served to a session the instant it's flagged as anomalous, so a
// rogue admin's export appears to succeed while security quietly gathers proof
// and no real customer data actually leaves the bank.
function seedDecoyCustomers() {
  const insert = db.prepare(
    "INSERT INTO decoy_customers (name, account_number, card_number_masked, balance) VALUES (?, ?, ?, ?)"
  );
  const decoyFirstNames = [
    "Rahul", "Karan", "Rajesh", "Suresh", "Manoj", "Deepak", "Sanjay", "Ashok",
    "Pooja", "Neha", "Kavita", "Sunita", "Meena", "Rekha", "Geeta", "Asha"
  ];
  const decoyLastNames = [
    "Agarwal", "Bansal", "Chopra", "Dixit", "Enagandula", "Firodia", "Ghosh", "Hegde"
  ];
  for (let i = 0; i < 300; i++) {
    const name = `${decoyFirstNames[i % decoyFirstNames.length]} ${decoyLastNames[(i * 5) % decoyLastNames.length]}`;
    const account = `BOM${(900000000 + i).toString()}`;
    const card = `4590 **** **** ${(9000 + i).toString().slice(-4)}`;
    const balance = Math.round((5000 + Math.random() * 495000) * 100) / 100;
    insert.run(name, account, card, balance);
  }
}

seedUsers();
seedCustomers();
seedDecoyCustomers();
