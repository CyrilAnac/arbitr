ALTER TABLE proposals RENAME COLUMN kanban TO ticket;
--> statement-breakpoint
CREATE TABLE ticket_exports (
  id TEXT PRIMARY KEY REFERENCES proposals(id),
  project TEXT NOT NULL REFERENCES projects(id),
  claim TEXT,
  expires TEXT,
  external_tool TEXT,
  external_ref TEXT,
  external_url TEXT,
  exported_at TEXT,
  legacy_state TEXT
);
--> statement-breakpoint
INSERT INTO ticket_exports(id, project, legacy_state)
SELECT proposal, project, CASE WHEN stage='À faire' THEN NULL ELSE stage END
FROM entries WHERE stage<>'';
--> statement-breakpoint
CREATE INDEX ticket_exports_project ON ticket_exports(project, exported_at);
--> statement-breakpoint
ALTER TABLE entries DROP COLUMN stage;
