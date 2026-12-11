CREATE TABLE imports (project TEXT NOT NULL REFERENCES projects(id), fingerprint TEXT NOT NULL, source TEXT NOT NULL REFERENCES sources(id), first_point TEXT NOT NULL REFERENCES proposals(id), PRIMARY KEY(project,fingerprint));
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN review_token TEXT;
