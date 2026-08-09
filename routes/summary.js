const express = require('express');
const { db } = require('../db');
const { authRequired } = require('./auth');

const router = express.Router();
router.use(authRequired(['supervisor']));

// NOTE: these columns are meant to follow a LEFT JOIN from a dimension table
// (vaccinators/clusters/epas) out to weekly_entries, so a group with zero
// entries still produces one phantom row. COUNT(w.id) (not COUNT(*)) and
// NULLIF guard against that - otherwise "entries" and every percentage
// would read 0%/1 instead of a true empty state.
const SUM_COLS = `
  COUNT(w.id) AS entries,
  COALESCE(SUM(new_hh_registered),0) AS new_hh_registered,
  COALESCE(SUM(old_hh_registered),0) AS old_hh_registered,
  COALESCE(SUM(female_hh_registered),0) AS female_hh_registered,
  COALESCE(SUM(chicken_registered),0) AS chicken_registered,
  COALESCE(SUM(new_hh_vaccinated),0) AS new_hh_vaccinated,
  COALESCE(SUM(old_hh_vaccinated),0) AS old_hh_vaccinated,
  COALESCE(SUM(female_hh_vaccinated),0) AS female_hh_vaccinated,
  COALESCE(SUM(chicken_vaccinated),0) AS chicken_vaccinated,
  COALESCE(SUM(vials_issued),0) AS vials_issued,
  COALESCE(SUM(vials_used),0) AS vials_used,
  COALESCE(SUM(vials_wasted),0) AS vials_wasted,
  COALESCE(SUM(vials_outsourced),0) AS vials_outsourced,
  COALESCE(SUM(vials_paid),0) AS vials_paid,
  ROUND(100.0 * SUM(CASE WHEN cv_audit = 'Yes' THEN 1 ELSE 0 END) / NULLIF(COUNT(w.id), 0), 1) AS cv_audit_pct,
  ROUND(100.0 * SUM(CASE WHEN storage_monitoring = 'Yes' THEN 1 ELSE 0 END) / NULLIF(COUNT(w.id), 0), 1) AS storage_monitoring_pct,
  ROUND(100.0 * SUM(CASE WHEN cv_mapping = 'Yes' THEN 1 ELSE 0 END) / NULLIF(COUNT(w.id), 0), 1) AS cv_mapping_pct
`;

// Individual sheet equivalent: all-time totals per vaccinator.
router.get('/individual', (req, res) => {
  const rows = db.prepare(`
    SELECT v.id AS vaccinator_id, v.sn, e.name AS epa, c.name AS cluster, v.name,
      ${SUM_COLS}
    FROM vaccinators v
    JOIN clusters c ON c.id = v.cluster_id
    JOIN epas e ON e.id = c.epa_id
    LEFT JOIN weekly_entries w ON w.vaccinator_id = v.id
    GROUP BY v.id
    ORDER BY e.name, c.name, v.name
  `).all();
  res.json(rows);
});

// Cluster sheet equivalent.
router.get('/cluster', (req, res) => {
  const rows = db.prepare(`
    SELECT c.id AS cluster_id, e.name AS epa, c.name AS cluster,
      ${SUM_COLS}
    FROM clusters c
    JOIN epas e ON e.id = c.epa_id
    LEFT JOIN vaccinators v ON v.cluster_id = c.id
    LEFT JOIN weekly_entries w ON w.vaccinator_id = v.id
    GROUP BY c.id
    ORDER BY e.name, c.name
  `).all();
  res.json(rows);
});

// EPA sheet equivalent.
router.get('/epa', (req, res) => {
  const rows = db.prepare(`
    SELECT e.id AS epa_id, e.name AS epa,
      ${SUM_COLS}
    FROM epas e
    LEFT JOIN clusters c ON c.epa_id = e.id
    LEFT JOIN vaccinators v ON v.cluster_id = c.id
    LEFT JOIN weekly_entries w ON w.vaccinator_id = v.id
    GROUP BY e.id
    ORDER BY e.name
  `).all();
  res.json(rows);
});

// Balaka District sheet equivalent: single grand-total row.
router.get('/district', (req, res) => {
  const row = db.prepare(`SELECT 'Balaka' AS district, ${SUM_COLS} FROM weekly_entries w`).get();
  res.json(row);
});

// Weekly Summary sheet equivalent: EPA x Cluster breakdown per ISO week.
router.get('/weekly', (req, res) => {
  const { week_start } = req.query;
  const params = [];
  let where = '';
  if (week_start) {
    where = 'WHERE w.week_start = ?';
    params.push(week_start);
  }
  const rows = db.prepare(`
    SELECT w.week_start,
      date(w.week_start, '+6 days') AS week_end,
      e.name AS epa, c.name AS cluster,
      ${SUM_COLS}
    FROM weekly_entries w
    JOIN vaccinators v ON v.id = w.vaccinator_id
    JOIN clusters c ON c.id = v.cluster_id
    JOIN epas e ON e.id = c.epa_id
    ${where}
    GROUP BY w.week_start, c.id
    ORDER BY w.week_start DESC, e.name, c.name
  `).all(...params);
  res.json(rows);
});

// Monthly Summary sheet equivalent: EPA x Cluster breakdown per calendar month.
router.get('/monthly', (req, res) => {
  const { month } = req.query; // format YYYY-MM
  const params = [];
  let where = '';
  if (month) {
    where = "WHERE strftime('%Y-%m', w.week_start) = ?";
    params.push(month);
  }
  const rows = db.prepare(`
    SELECT strftime('%Y-%m', w.week_start) AS month,
      e.name AS epa, c.name AS cluster,
      ${SUM_COLS}
    FROM weekly_entries w
    JOIN vaccinators v ON v.id = w.vaccinator_id
    JOIN clusters c ON c.id = v.cluster_id
    JOIN epas e ON e.id = c.epa_id
    ${where}
    GROUP BY month, c.id
    ORDER BY month DESC, e.name, c.name
  `).all(...params);
  res.json(rows);
});

module.exports = router;
