const Database = require('better-sqlite3');
const path = 'C:/Users/THINPAD T470S/Downloads/balaka-vims/balaka-vims/db/balaka';
const db = new Database(path);
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log("Tables found:", tables);