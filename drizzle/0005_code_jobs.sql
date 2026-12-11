ALTER TABLE proposals ADD COLUMN code_claim TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN code_claim_until TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN code_error TEXT;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN runner_seen TEXT;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN runner_name TEXT;
--> statement-breakpoint
CREATE INDEX proposals_code_jobs ON proposals(project,status) WHERE check_code=1 AND code_status IS NULL AND code_error IS NULL;
