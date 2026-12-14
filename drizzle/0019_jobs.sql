-- Travaux du runner (et réservations des agents) dans une seule file : une
-- ligne par travail demandé, réservé ou en échec. Elle disparaît quand le
-- résultat est écrit dans la table du domaine, ou avec sa cible.
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('check', 'review', 'hypothesis', 'source', 'ticket')),
  target TEXT NOT NULL,
  requested TEXT NOT NULL,
  claim TEXT,
  claim_until TEXT,
  error TEXT,
  UNIQUE(kind, target)
);
--> statement-breakpoint
CREATE INDEX jobs_queue ON jobs(requested) WHERE error IS NULL;
--> statement-breakpoint
INSERT INTO jobs(id,kind,target,requested,claim,claim_until,error)
SELECT lower(hex(randomblob(16))),'check',id,created,code_claim,code_claim_until,code_error FROM proposals
WHERE check_code=1 AND code_status IS NULL;
--> statement-breakpoint
INSERT INTO jobs(id,kind,target,requested,claim,claim_until,error)
SELECT lower(hex(randomblob(16))),'review',id,ai_requested,ai_claim,ai_claim_until,ai_error FROM proposals
WHERE ai_requested IS NOT NULL AND ai_review IS NULL;
--> statement-breakpoint
INSERT INTO jobs(id,kind,target,requested,claim,claim_until,error)
SELECT lower(hex(randomblob(16))),'hypothesis',id,ai_requested,ai_claim,ai_claim_until,ai_error FROM questions
WHERE ai_requested IS NOT NULL AND ai_hypothesis IS NULL AND status='open';
--> statement-breakpoint
INSERT INTO jobs(id,kind,target,requested,claim,claim_until,error)
SELECT lower(hex(randomblob(16))),'source',id,requested,claim,claim_until,error FROM source_jobs
WHERE done_at IS NULL;
--> statement-breakpoint
INSERT INTO jobs(id,kind,target,requested,claim,claim_until,error)
SELECT lower(hex(randomblob(16))),'ticket',id,COALESCE(export_requested,created),claim,expires,export_error FROM ticket_exports
WHERE exported_at IS NULL;
--> statement-breakpoint
DROP INDEX proposals_code_jobs;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN check_code;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN code_claim;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN code_claim_until;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN code_error;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN ai_requested;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN ai_claim;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN ai_claim_until;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN ai_error;
--> statement-breakpoint
ALTER TABLE questions DROP COLUMN ai_requested;
--> statement-breakpoint
ALTER TABLE questions DROP COLUMN ai_claim;
--> statement-breakpoint
ALTER TABLE questions DROP COLUMN ai_claim_until;
--> statement-breakpoint
ALTER TABLE questions DROP COLUMN ai_error;
--> statement-breakpoint
ALTER TABLE source_jobs DROP COLUMN claim;
--> statement-breakpoint
ALTER TABLE source_jobs DROP COLUMN claim_until;
--> statement-breakpoint
ALTER TABLE source_jobs DROP COLUMN error;
--> statement-breakpoint
ALTER TABLE ticket_exports DROP COLUMN claim;
--> statement-breakpoint
ALTER TABLE ticket_exports DROP COLUMN expires;
--> statement-breakpoint
ALTER TABLE ticket_exports DROP COLUMN export_requested;
--> statement-breakpoint
ALTER TABLE ticket_exports DROP COLUMN export_error;
--> statement-breakpoint
-- Dépôt de source ou ticket à créer : un travail pour le runner.
CREATE TRIGGER jobs_source_new AFTER INSERT ON source_jobs WHEN NEW.done_at IS NULL
BEGIN INSERT INTO jobs(id,kind,target,requested) VALUES(lower(hex(randomblob(16))),'source',NEW.id,NEW.requested); END;
--> statement-breakpoint
CREATE TRIGGER jobs_ticket_new AFTER INSERT ON ticket_exports WHEN NEW.exported_at IS NULL
BEGIN INSERT INTO jobs(id,kind,target,requested) VALUES(lower(hex(randomblob(16))),'ticket',NEW.id,NEW.created); END;
--> statement-breakpoint
-- Résultat écrit : le travail est fait.
CREATE TRIGGER jobs_check_done AFTER UPDATE OF code_status ON proposals WHEN NEW.code_status IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='check' AND target=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_review_done AFTER UPDATE OF ai_review ON proposals WHEN NEW.ai_review IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='review' AND target=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_hypothesis_done AFTER UPDATE OF ai_hypothesis ON questions WHEN NEW.ai_hypothesis IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='hypothesis' AND target=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_source_done AFTER UPDATE OF done_at ON source_jobs WHEN NEW.done_at IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='source' AND target=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_ticket_done AFTER UPDATE OF exported_at ON ticket_exports WHEN NEW.exported_at IS NOT NULL
BEGIN DELETE FROM jobs WHERE kind='ticket' AND target=NEW.id; END;
--> statement-breakpoint
-- Cible supprimée : son travail aussi.
CREATE TRIGGER jobs_proposal_gone AFTER DELETE ON proposals
BEGIN DELETE FROM jobs WHERE kind IN ('check', 'review') AND target=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_question_gone AFTER DELETE ON questions
BEGIN DELETE FROM jobs WHERE kind='hypothesis' AND target=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_source_gone AFTER DELETE ON source_jobs
BEGIN DELETE FROM jobs WHERE kind='source' AND target=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER jobs_ticket_gone AFTER DELETE ON ticket_exports
BEGIN DELETE FROM jobs WHERE kind='ticket' AND target=OLD.id; END;
