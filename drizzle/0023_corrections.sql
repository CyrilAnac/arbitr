-- Correction proposée par l'IA pour une carte ou la version courante d'une
-- fiche, à partir de ses analyses et d'une demande (fix_request) : titre,
-- contenu et note (fix, JSON), datée (fix_at). Locale, jamais écrite dans le
-- dépôt ; reprise par un humain dans la carte ou dans une mise à jour à arbitrer.
ALTER TABLE proposals ADD COLUMN fix_request TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN fix TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN fix_at TEXT;
--> statement-breakpoint
-- Nouvelle sorte de travail (fix) : la table est reconstruite ; les déclencheurs
-- qui la nomment restent valables (renommage sans réécriture).
PRAGMA legacy_alter_table=ON;
--> statement-breakpoint
CREATE TABLE jobs_new (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('check', 'review', 'fix', 'hypothesis', 'source', 'ticket')),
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
CREATE TRIGGER jobs_fix_done AFTER UPDATE OF fix ON proposals WHEN NEW.fix IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='fix' AND target=NEW.id; END;
--> statement-breakpoint
DROP TRIGGER jobs_proposal_gone;
--> statement-breakpoint
CREATE TRIGGER jobs_proposal_gone AFTER DELETE ON proposals
BEGIN DELETE FROM jobs WHERE kind IN ('check', 'review', 'fix') AND target=OLD.id; END;
