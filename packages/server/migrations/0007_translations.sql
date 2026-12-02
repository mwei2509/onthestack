-- Each card's Translation, one per Oracle ID for every game (ADR 0148). A flagged one isn't used (ADR 0153).
CREATE TABLE translations (
  oracle_id TEXT PRIMARY KEY REFERENCES cards (oracle_id),
  abilities TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('drafted', 'flagged', 'reviewed')),
  source TEXT NOT NULL,
  note TEXT,
  written_at TEXT NOT NULL
);
