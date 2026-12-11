ALTER TABLE sources ADD COLUMN key_document INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_requested TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_review TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_at TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_claim TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_claim_until TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN ai_error TEXT;
