const Database = require('better-sqlite3');
const db = new Database('./db/balaka.db');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log("Tables in balaka.db:", tables);
if (tables.some(t => t.name === 'vaccinators')) {
  const count = db.prepare("SELECT COUNT(*) as c FROM vaccinators").get();
  console.log("Vaccinator count:", count.c);
}