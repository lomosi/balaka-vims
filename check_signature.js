const fs = require('fs');
const buf = fs.readFileSync('./db/balaka');
console.log("First 16 bytes:", buf.slice(0, 16).toString());
console.log("File size:", buf.length, "bytes");