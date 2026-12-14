-- Réponse trouvée dans une source déposée : relevée par le runner à l'analyse
-- de la source, avec l'extrait qui la contient, puis confirmée ou écartée par
-- un humain. Confirmée, elle clôt la question avec cette source
-- (answer_source), sans nouvelle analyse. Une source plus récente remplace la
-- réponse proposée par une précédente.
ALTER TABLE questions ADD COLUMN proposed_answer TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN proposed_quote TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN proposed_source TEXT REFERENCES sources(id);
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN proposed_at TEXT;
