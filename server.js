require('./db'); // ensures schema exists before routes load
const path = require('path');
const express = require('express');
const cors = require('cors');

const { router: authRouter } = require('./routes/auth');
const rosterRouter = require('./routes/roster');
const entriesRouter = require('./routes/entries');
const summaryRouter = require('./routes/summary');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRouter);
app.use('/api/roster', rosterRouter);
app.use('/api/entries', entriesRouter);
app.use('/api/summary', summaryRouter);

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// Serve the PWA
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Balaka VIMS running on http://localhost:${PORT}`);
});
