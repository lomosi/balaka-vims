const express = require('express');
const { db } = require('../db');

const router = express.Router();

// Public roster endpoints - used to populate the EPA -> Cluster -> Name
// picker on the login screen. No entry data is exposed here.
router.get('/epas', (req, res) => {
  res.json(db.prepare('SELECT id, name FROM epas ORDER BY name').all());
});

router.get('/clusters', (req, res) => {
  const { epa_id } = req.query;
  const rows = epa_id
    ? db.prepare('SELECT id, epa_id, name FROM clusters WHERE epa_id = ? ORDER BY name').all(epa_id)
    : db.prepare('SELECT id, epa_id, name FROM clusters ORDER BY name').all();
  res.json(rows);
});

router.get('/vaccinators', (req, res) => {
  const { cluster_id } = req.query;
  const rows = cluster_id
    ? db.prepare('SELECT id, sn, cluster_id, name FROM vaccinators WHERE cluster_id = ? AND active = 1 ORDER BY name').all(cluster_id)
    : db.prepare('SELECT id, sn, cluster_id, name FROM vaccinators WHERE active = 1 ORDER BY name').all();
  res.json(rows);
});

module.exports = router;
