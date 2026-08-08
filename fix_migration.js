const Database = require('better-sqlite3');
const db = new Database('./db/balaka');

const cols = db.prepare("PRAGMA table_info(weekly_entries)").all().map(c => c.name);
console.log("Old columns:", cols);

db.exec("ALTER TABLE weekly_entries RENAME TO weekly_entries_old");

const schema = require('fs').readFileSync('./db/schema.sql', 'utf8');
const createStmt = schema.match(/CREATE TABLE IF NOT EXISTS weekly_entries \([\s\S]*?\);/)[0];
db.exec(createStmt);

const newCols = db.prepare("PRAGMA table_info(weekly_entries)").all().map(c => c.name);
const shared = newCols.filter(c => cols.includes(c) && c !== 'id');

db.exec(`INSERT INTO weekly_entries (${shared.join(",")}) SELECT ${shared.join(",")} FROM weekly_entries_old`);

db.exec("DROP TABLE weekly_entries_old");

console.log("Migration done. New columns:", newCols);