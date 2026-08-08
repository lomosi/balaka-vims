-- Balaka District Vaccination Information Management System
-- SQLite schema. Mirrors the structure of TRIAL-BALAKA_DATA_5.xlsx:
-- Weekly Entries (raw log) -> Individual -> Cluster -> EPA -> District (rollups)
-- Weekly Summary / Monthly Summary are derived by date grouping.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS epas (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS clusters (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  epa_id  INTEGER NOT NULL REFERENCES epas(id),
  name    TEXT NOT NULL,
  UNIQUE(epa_id, name)
);

CREATE TABLE IF NOT EXISTS vaccinators (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sn           INTEGER,
  cluster_id   INTEGER NOT NULL REFERENCES clusters(id),
  name         TEXT NOT NULL,
  pin_hash     TEXT NOT NULL,          -- default PIN '1234', hashed
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS supervisors (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  name           TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per Community Vaccinator per week (matches "Weekly Entries" sheet).
-- Upserted from the mobile app on sync, keyed on (vaccinator_id, week_start).
CREATE TABLE IF NOT EXISTS weekly_entries (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  client_uuid           TEXT NOT NULL UNIQUE,   -- generated on-device, makes sync idempotent
  vaccinator_id         INTEGER NOT NULL REFERENCES vaccinators(id),
  week_start            TEXT NOT NULL,          -- ISO date (Monday)
  new_hh_registered     INTEGER NOT NULL DEFAULT 0,
  old_hh_registered     INTEGER NOT NULL DEFAULT 0,
  female_hh_registered  INTEGER NOT NULL DEFAULT 0,
  chicken_registered    INTEGER NOT NULL DEFAULT 0,
  new_hh_vaccinated     INTEGER NOT NULL DEFAULT 0,
  old_hh_vaccinated     INTEGER NOT NULL DEFAULT 0,
  female_hh_vaccinated  INTEGER NOT NULL DEFAULT 0,
  chicken_vaccinated    INTEGER NOT NULL DEFAULT 0,
  vials_issued          INTEGER NOT NULL DEFAULT 0,
  vials_used             INTEGER NOT NULL DEFAULT 0,
  vials_wasted           INTEGER NOT NULL DEFAULT 0,
  vials_outsourced       INTEGER NOT NULL DEFAULT 0,
  vials_paid              INTEGER NOT NULL DEFAULT 0,
  cv_audit               TEXT,                  -- 'Yes' | 'No' | NULL
  storage_monitoring     TEXT,
  cv_mapping             TEXT,
  officer_name           TEXT,                  -- name of the AVO/AHSA who entered this on the CV's behalf
  officer_role           TEXT,                  -- 'AVO' | 'AHSA'
  created_at             TEXT NOT NULL DEFAULT (datetime('now')),
  synced_at               TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(vaccinator_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_entries_week ON weekly_entries(week_start);
CREATE INDEX IF NOT EXISTS idx_entries_vaccinator ON weekly_entries(vaccinator_id);
CREATE INDEX IF NOT EXISTS idx_vaccinators_cluster ON vaccinators(cluster_id);
CREATE INDEX IF NOT EXISTS idx_clusters_epa ON clusters(epa_id);
