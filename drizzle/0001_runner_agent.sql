-- Agent du runner (commande et version) ou raison de son indisponibilité.
ALTER TABLE projects ADD COLUMN runner_agent TEXT;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN runner_agent_error TEXT;
