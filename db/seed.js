// Seeds EPAs, Clusters and Vaccinators from the original spreadsheet roster.
// Safe to re-run: uses INSERT OR IGNORE keyed on unique names.
// Every vaccinator gets the default PIN 1234 - they should change it on
// first login in a future iteration (see README "Next steps").

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { db } = require('./index');

const roster = JSON.parse(fs.readFileSync(path.join(__dirname, 'roster.json'), 'utf8'));
const DEFAULT_PIN = '1234';
const DEFAULT_SUPERVISOR_PASSWORD = 'balaka2026';

function seed() {
  const insertEpa = db.prepare('INSERT OR IGNORE INTO epas (name) VALUES (?)');
  const getEpa = db.prepare('SELECT id FROM epas WHERE name = ?');
  const insertCluster = db.prepare('INSERT OR IGNORE INTO clusters (epa_id, name) VALUES (?, ?)');
  const getCluster = db.prepare('SELECT id FROM clusters WHERE epa_id = ? AND name = ?');
  const insertVaccinator = db.prepare(
    `INSERT INTO vaccinators (sn, cluster_id, name, pin_hash)
     VALUES (?, ?, ?, ?)`
  );
  const countVaccinators = db.prepare('SELECT COUNT(*) AS c FROM vaccinators').get();

  if (countVaccinators.c > 0) {
    console.log(`Vaccinators already seeded (${countVaccinators.c} rows). Skipping roster seed.`);
  } else {
    const pinHash = bcrypt.hashSync(DEFAULT_PIN, 8);
    const tx = db.transaction((people) => {
      for (const p of people) {
        insertEpa.run(p.epa);
        const epaRow = getEpa.get(p.epa);
        insertCluster.run(epaRow.id, p.cluster);
        const clusterRow = getCluster.get(epaRow.id, p.cluster);
        insertVaccinator.run(p.sn, clusterRow.id, p.name, pinHash);
      }
    });
    tx(roster);
    console.log(`Seeded ${roster.length} vaccinators across EPAs/Clusters. Default PIN: ${DEFAULT_PIN}`);
  }

  const supCount = db.prepare('SELECT COUNT(*) AS c FROM supervisors').get();
  if (supCount.c === 0) {
    const passHash = bcrypt.hashSync(DEFAULT_SUPERVISOR_PASSWORD, 8);
    db.prepare('INSERT INTO supervisors (username, password_hash, name) VALUES (?, ?, ?)')
      .run('admin', passHash, 'District Office');
    console.log(`Created default supervisor login -> username: admin / password: ${DEFAULT_SUPERVISOR_PASSWORD}`);
  } else {
    console.log('Supervisor account already exists. Skipping.');
  }
}

seed();
