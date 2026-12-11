ALTER TABLE proposals ADD COLUMN check_code INTEGER NOT NULL DEFAULT 0 CHECK(check_code IN (0,1));
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN code_status TEXT CHECK(code_status IN ('Pas implémenté','Partiellement','Déjà fait','Écart'));
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN code_comment TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN checked_at TEXT;
--> statement-breakpoint
CREATE INDEX proposals_code_queue ON proposals(project,code_status) WHERE check_code=1 AND status='approved';
