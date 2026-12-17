-- Fiches et questions supprimées ici : leur fichier est retiré de docs/arbitr
-- et n'est plus relu (sinon il serait adopté à nouveau).
CREATE TABLE deletions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('fiche', 'question')),
  at TEXT NOT NULL
);
