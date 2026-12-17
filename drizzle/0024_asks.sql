-- Demandes à l'IA depuis un onglet du panneau latéral (mode) : question à
-- laquelle elle répond avec le projet (answer), ou début d'une question ou
-- d'une fiche à rédiger (question, fiche). Résultat en JSON, recoupé par le
-- serveur. Locales (.arbitr/), jamais écrites dans le dépôt.
CREATE TABLE asks (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK(mode IN ('answer', 'question', 'fiche')),
  text TEXT NOT NULL,
  result TEXT,
  created TEXT NOT NULL,
  answered_at TEXT
);
--> statement-breakpoint
-- Nouvelle sorte de travail (ask) : la table est reconstruite ; les déclencheurs
-- qui la nomment restent valables (renommage sans réécriture).
PRAGMA legacy_alter_table=ON;
--> statement-breakpoint
CREATE TABLE jobs_new (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('check', 'review', 'fix', 'hypothesis', 'ask', 'source', 'ticket')),
  target TEXT NOT NULL,
  requested TEXT NOT NULL,
  claim TEXT,
  claim_until TEXT,
  error TEXT,
  UNIQUE(kind, target)
);
--> statement-breakpoint
INSERT INTO jobs_new(id,kind,target,requested,claim,claim_until,error)
SELECT id,kind,target,requested,claim,claim_until,error FROM jobs;
--> statement-breakpoint
DROP TABLE jobs;
--> statement-breakpoint
ALTER TABLE jobs_new RENAME TO jobs;
--> statement-breakpoint
PRAGMA legacy_alter_table=OFF;
--> statement-breakpoint
CREATE INDEX jobs_queue ON jobs(requested) WHERE error IS NULL;
--> statement-breakpoint
CREATE TRIGGER jobs_ask_done AFTER UPDATE OF result ON asks WHEN NEW.result IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='ask' AND target=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_ask_gone AFTER DELETE ON asks
BEGIN DELETE FROM jobs WHERE kind='ask' AND target=OLD.id; END;
