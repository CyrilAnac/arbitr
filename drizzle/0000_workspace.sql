CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sources (id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(id), title TEXT NOT NULL, transcript TEXT NOT NULL, url TEXT NOT NULL, created TEXT NOT NULL, fingerprint TEXT NOT NULL, UNIQUE(project,fingerprint));
--> statement-breakpoint
CREATE TABLE proposals (id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(id), source TEXT NOT NULL REFERENCES sources(id), title TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL, quote TEXT NOT NULL, version TEXT NOT NULL, scope TEXT NOT NULL, comment TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', wiki INTEGER NOT NULL DEFAULT 1, kanban INTEGER NOT NULL DEFAULT 0, target TEXT, base_rev INTEGER, rev INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE entries (id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(id), proposal TEXT NOT NULL REFERENCES proposals(id), rev INTEGER NOT NULL, wiki INTEGER NOT NULL, stage TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX proposals_project ON proposals(project,status);
