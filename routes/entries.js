const express = require('express');
const { db } = require('../db');
const { authRequired } = require('./auth');

const router = express.Router();

const FIELDS = [
  'new_hh_registered', 'old_hh_registered', 'female_hh_registered', 'chicken_registered',
  'new_hh_vaccinated', 'old_hh_vaccinated', 'female_hh_vaccinated', 'chicken_vaccinated',
  'vials_issued', 'vials_used', 'vials_wasted', 'vials_outsourced', 'vials_paid',
  'cv_audit', 'storage_monitoring', 'cv_mapping'
];

const findVaccinator = db.prepare('SELECT id FROM vaccinators WHERE id = ? AND active = 1');

const upsert = db.prepare(`
  INSERT INTO weekly_entries (
    client_uuid, vaccinator_id, week_start,
    new_hh_registered, old_hh_registered, female_hh_registered, chicken_registered,
    new_hh_vaccinated, old_hh_vaccinated, female_hh_vaccinated, chicken_vaccinated,
    vials_issued, vials_used, vials_wasted, vials_outsourced, vials_paid,
    cv_audit, storage_monitoring, cv_mapping, officer_name, officer_role, synced_at
  ) VALUES (
    @client_uuid, @vaccinator_id, @week_start,
    @new_hh_registered, @old_hh_registered, @female_hh_registered, @chicken_registered,
    @new_hh_vaccinated, @old_hh_vaccinated, @female_hh_vaccinated, @chicken_vaccinated,
    @vials_issued, @vials_used, @vials_wasted, @vials_outsourced, @vials_paid,
    @cv_audit, @storage_monitoring, @cv_mapping, @officer_name, @officer_role, datetime('now')
  )
  ON CONFLICT(vaccinator_id, week_start) DO UPDATE SET
    new_hh_registered = excluded.new_hh_registered,
    old_hh_registered = excluded.old_hh_registered,
    female_hh_registered = excluded.female_hh_registered,
    chicken_registered = excluded.chicken_registered,
    new_hh_vaccinated = excluded.new_hh_vaccinated,
    old_hh_vaccinated = excluded.old_hh_vaccinated,
    female_hh_vaccinated = excluded.female_hh_vaccinated,
    chicken_vaccinated = excluded.chicken_vaccinated,
    vials_issued = excluded.vials_issued,
    vials_used = excluded.vials_used,
    vials_wasted = excluded.vials_wasted,
    vials_outsourced = excluded.vials_outsourced,
    vials_paid = excluded.vials_paid,
    cv_audit = excluded.cv_audit,
    storage_monitoring = excluded.storage_monitoring,
    cv_mapping = excluded.cv_mapping,
    officer_name = excluded.officer_name,
    officer_role = excluded.officer_role,
    synced_at = datetime('now')
`);

function normalize(e, officer) {
  const row = {
    client_uuid: e.client_uuid,
    vaccinator_id: Number(e.vaccinator_id),
    week_start: e.week_start,
    officer_name: officer.officer_name,
    officer_role: officer.officer_role
  };
  for (const f of FIELDS) {
    if (['cv_audit', 'storage_monitoring', 'cv_mapping'].includes(f)) {
      row[f] = e[f] ?? null;
    } else {
      row[f] = Number.isFinite(Number(e[f])) ? Number(e[f]) : 0;
    }
  }
  return row;
}

// An AVO/AHSA pushes one or more locally-queued weekly entries, each one
// submitted on behalf of a specific CV (identified by vaccinator_id, picked
// from the roster in the app). Idempotent: safe to resend the same
// client_uuid after a dropped connection.
router.post('/sync', authRequired(['officer']), (req, res) => {
  const { entries } = req.body;
  if (!Array.isArray(entries) || entries.length === 0) {
    return res.status(400).json({ error: 'entries[] is required' });
  }

  const results = [];
  const tx = db.transaction((list) => {
    for (const e of list) {
      if (!e.client_uuid || !e.week_start || !e.vaccinator_id) {
        results.push({ client_uuid: e.client_uuid, status: 'error', message: 'client_uuid, week_start and vaccinator_id are required' });
        continue;
      }
      if (!findVaccinator.get(e.vaccinator_id)) {
        results.push({ client_uuid: e.client_uuid, status: 'error', message: 'Unknown or inactive vaccinator_id' });
        continue;
      }
      try {
        upsert.run(normalize(e, req.user));
        results.push({ client_uuid: e.client_uuid, status: 'ok' });
      } catch (err) {
        results.push({ client_uuid: e.client_uuid, status: 'error', message: err.message });
      }
    }
  });
  tx(entries);

  res.json({ results });
});

module.exports = router;
