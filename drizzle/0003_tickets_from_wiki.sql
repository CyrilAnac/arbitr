-- Un ticket part toujours d'une fiche du wiki : les cartes mises dans Tickets
-- sans être publiées deviennent des fiches, et chaque ticket suit sa fiche.
UPDATE entries SET wiki=1 WHERE wiki=0 AND proposal IN (
  SELECT id FROM proposals WHERE status='approved' AND wiki=0 AND ticket=1
);
--> statement-breakpoint
INSERT INTO entries(id,project,proposal,rev,wiki)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-a'
  || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
  p.project,p.id,1,1
FROM proposals p
WHERE p.status='approved' AND p.wiki=0 AND p.ticket=1
  AND NOT EXISTS(SELECT 1 FROM entries e WHERE e.proposal=p.id)
  AND NOT EXISTS(SELECT 1 FROM revisions r WHERE r.proposal=p.id);
--> statement-breakpoint
INSERT OR IGNORE INTO revisions(entry,rev,proposal,origin,at)
SELECT e.id,e.rev,e.proposal,'arbitrage',COALESCE(p.decided_at,p.created)
FROM entries e JOIN proposals p ON p.id=e.proposal
WHERE p.status='approved' AND p.wiki=0 AND p.ticket=1;
--> statement-breakpoint
UPDATE proposals SET wiki=1 WHERE status='approved' AND wiki=0 AND ticket=1;
--> statement-breakpoint
-- entry : la fiche du ticket, dont la version courante fait le contenu tant
-- que le ticket n'est pas exporté. proposal : la version envoyée à l'export.
CREATE TABLE tickets (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  entry TEXT REFERENCES entries(id),
  proposal TEXT NOT NULL REFERENCES proposals(id),
  created TEXT NOT NULL,
  claim TEXT,
  expires TEXT,
  external_tool TEXT,
  external_ref TEXT,
  external_url TEXT,
  exported_at TEXT,
  export_requested TEXT,
  export_error TEXT
);
--> statement-breakpoint
INSERT INTO tickets(id,project,entry,proposal,created,claim,expires,external_tool,external_ref,external_url,
  exported_at,export_requested,export_error)
SELECT t.id,t.project,
  COALESCE((SELECT e.id FROM entries e WHERE e.proposal=t.id),(SELECT r.entry FROM revisions r WHERE r.proposal=t.id LIMIT 1)),
  t.id,COALESCE(p.decided_at,p.created),t.claim,t.expires,t.external_tool,t.external_ref,t.external_url,
  t.exported_at,t.export_requested,t.export_error
FROM ticket_exports t JOIN proposals p ON p.id=t.id
ORDER BY t.rowid;
--> statement-breakpoint
DROP TABLE ticket_exports;
--> statement-breakpoint
ALTER TABLE tickets RENAME TO ticket_exports;
--> statement-breakpoint
CREATE INDEX ticket_exports_project ON ticket_exports(project, exported_at);
--> statement-breakpoint
CREATE INDEX ticket_exports_entry ON ticket_exports(entry, exported_at);
