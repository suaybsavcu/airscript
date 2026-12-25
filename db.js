const Database = require('better-sqlite3');
const path = require('path');

// DB_PATH: kalıcı disk (volume) yolu ya da testlerde ':memory:'
const db = new Database(process.env.DB_PATH || path.join(__dirname, 'airscript.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS deals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    real_link TEXT NOT NULL,
    start_bid INTEGER NOT NULL,
    current_bid INTEGER NOT NULL,
    current_bidder_id INTEGER,
    access_fee INTEGER NOT NULL DEFAULT 0,
    ends_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', -- open | closed
    winner_id INTEGER,
    winner_paid INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(current_bidder_id) REFERENCES users(id),
    FOREIGN KEY(winner_id) REFERENCES users(id),
    FOREIGN KEY(created_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(deal_id) REFERENCES deals(id),
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    stripe_session_id TEXT,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- pending | paid | failed
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(deal_id) REFERENCES deals(id),
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  -- Süresi dolan ihaleler 3 saniyede bir taranıyor; webhook ödemeyi oturum kimliğiyle arıyor.
  CREATE INDEX IF NOT EXISTS idx_deals_status_ends ON deals(status, ends_at);
  CREATE INDEX IF NOT EXISTS idx_bids_deal ON bids(deal_id);
  CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(stripe_session_id);
`);

module.exports = db;
