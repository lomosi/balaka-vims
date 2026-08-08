const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'balaka-vims-dev-secret-change-me';
// Shared PIN for field officers (Assistant Veterinary Officers / AHSAs) who
// enter data on behalf of Community Vaccinators. Not tied to a fixed roster -
// override with an environment variable before real rollout.
const OFFICER_PIN = process.env.OFFICER_PIN || '1234';
const router = express.Router();

function sign(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

// Officer login: an AVO or AHSA identifies themselves by name + role and a
// shared PIN. They are NOT a specific vaccinator - they submit weekly data
// on behalf of whichever CV reported to them (chosen per-entry in the app).
router.post('/officer-login', (req, res) => {
  const { name, officer_role, pin } = req.body;
  if (!name || !officer_role || !pin) {
    return res.status(400).json({ error: 'name, officer_role and pin are required' });
  }
  if (!['AVO', 'AHSA'].includes(officer_role)) {
    return res.status(400).json({ error: 'officer_role must be AVO or AHSA' });
  }
  if (String(pin) !== OFFICER_PIN) return res.status(401).json({ error: 'Incorrect PIN' });

  const token = sign({ role: 'officer', officer_name: name.trim(), officer_role });
  res.json({ token, role: 'officer', officer: { name: name.trim(), officer_role } });
});

// Supervisor / district office login.
router.post('/supervisor-login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password are required' });

  const s = db.prepare('SELECT * FROM supervisors WHERE username = ?').get(username);
  if (!s || !bcrypt.compareSync(password, s.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = sign({ role: 'supervisor', supervisor_id: s.id, name: s.name });
  res.json({ token, role: 'supervisor', supervisor: { id: s.id, name: s.name } });
});

function authRequired(roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Missing token' });
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (roles && !roles.includes(payload.role)) return res.status(403).json({ error: 'Forbidden' });
      req.user = payload;
      next();
    } catch (e) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

module.exports = { router, authRequired };
