const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'balaka.db');
const isNew = !fs.existsSync(DB_PATH);

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

// Always make sure schema exists (safe to run repeatedly - IF NOT EXISTS).
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// Lightweight migration: CREATE TABLE IF NOT EXISTS doesn't add new columns
// to a table that already exists (e.g. a database seeded before the
// officer_name/officer_role columns were introduced). Add anything missing.
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('weekly_entries', 'officer_name', 'TEXT');
ensureColumn('weekly_entries', 'officer_role', 'TEXT');

module.exports = { db, isNew, DB_PATH };
