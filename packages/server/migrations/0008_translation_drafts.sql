-- How many cards the model drafted each UTC day, for the daily cap (ADR 0151). Rule Translations don't count.
CREATE TABLE translation_drafts (
  day TEXT PRIMARY KEY,
  cards INTEGER NOT NULL
);
