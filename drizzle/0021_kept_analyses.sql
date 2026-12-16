-- Vérification du code et commentaire IA gardés avec la fiche : une nouvelle
-- version reprend ceux de la précédente (sauf si elle a les siens, ou une
-- demande en cours). code_rev / ai_rev : révision de la fiche sur laquelle
-- l'analyse a été faite quand le contenu (titre, contenu, type) a changé
-- depuis ; NULL : elle porte sur cette version.
ALTER TABLE proposals ADD COLUMN code_rev INTEGER;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_rev INTEGER;
--> statement-breakpoint
CREATE TRIGGER entries_keep_analyses AFTER UPDATE OF proposal ON entries WHEN NEW.proposal IS NOT OLD.proposal
BEGIN
  UPDATE proposals SET
    code_status=(SELECT o.code_status FROM proposals o WHERE o.id=OLD.proposal),
    code_comment=(SELECT o.code_comment FROM proposals o WHERE o.id=OLD.proposal),
    checked_at=(SELECT o.checked_at FROM proposals o WHERE o.id=OLD.proposal),
    code_rev=(SELECT CASE WHEN o.title=proposals.title AND o.body=proposals.body AND o.category=proposals.category
      THEN o.code_rev ELSE COALESCE(o.code_rev,OLD.rev) END FROM proposals o WHERE o.id=OLD.proposal)
  WHERE id=NEW.proposal AND code_status IS NULL
  AND (SELECT o.code_status FROM proposals o WHERE o.id=OLD.proposal) IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM jobs WHERE kind='check' AND target=NEW.proposal);
  UPDATE proposals SET
    ai_review=(SELECT o.ai_review FROM proposals o WHERE o.id=OLD.proposal),
    ai_at=(SELECT o.ai_at FROM proposals o WHERE o.id=OLD.proposal),
    ai_rev=(SELECT CASE WHEN o.title=proposals.title AND o.body=proposals.body AND o.category=proposals.category
      THEN o.ai_rev ELSE COALESCE(o.ai_rev,OLD.rev) END FROM proposals o WHERE o.id=OLD.proposal)
  WHERE id=NEW.proposal AND ai_review IS NULL
  AND (SELECT o.ai_review FROM proposals o WHERE o.id=OLD.proposal) IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM jobs WHERE kind='review' AND target=NEW.proposal);
END;
