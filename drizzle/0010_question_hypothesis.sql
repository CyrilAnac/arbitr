-- Hypothèse IA d'une question : idée de réponse préparée par le runner à
-- partir du wiki et des documents clés, comme le commentaire IA d'une carte.
ALTER TABLE questions ADD COLUMN ai_requested TEXT;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN ai_hypothesis TEXT;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN ai_at TEXT;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN ai_claim TEXT;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN ai_claim_until TEXT;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN ai_error TEXT;
