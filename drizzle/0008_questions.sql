-- Questions ouvertes : une section à part, hors du wiki. asked_by : origine
-- (partie prenante, ou « Agent ») ; asked_to : destinataire. Une réponse clôt
-- la question et devient une source (answer_source), dont le runner propose
-- des cartes à arbitrer.
CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  asked_by TEXT NOT NULL DEFAULT '',
  asked_to TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '',
  source TEXT REFERENCES sources(id),
  quote TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'answered', 'dropped')),
  answer TEXT NOT NULL DEFAULT '',
  answered_at TEXT,
  answer_source TEXT REFERENCES sources(id)
);
--> statement-breakpoint
CREATE INDEX questions_project ON questions(project, status);
--> statement-breakpoint
-- Les cartes « Question ouverte » (à trancher, ou fiches publiées) deviennent
-- des questions ouvertes ; le destinataire est leur première partie prenante.
INSERT INTO questions(id,project,title,body,asked_to,priority,source,quote,created)
SELECT lower(hex(randomblob(16))),p.project,p.title,p.body,
  COALESCE(json_extract(p.stakeholders,'$[0]'),''),p.priority,p.source,COALESCE(p.quote,''),p.created
FROM proposals p
WHERE p.category IN ('Question ouverte','Question') AND (
  (p.status='pending' AND p.target IS NULL)
  OR EXISTS(SELECT 1 FROM entries e WHERE e.proposal=p.id AND e.wiki=1)
);
--> statement-breakpoint
-- Leurs fiches quittent le wiki (le fichier du dépôt est retiré à la synchronisation).
UPDATE entries SET wiki=0,rev=rev+1 WHERE wiki=1 AND proposal IN (
  SELECT id FROM proposals WHERE category IN ('Question ouverte','Question')
);
--> statement-breakpoint
-- Les cartes à trancher sont écartées (elles restent liées à leur import).
UPDATE proposals SET status='rejected',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  comment=CASE WHEN comment='' THEN 'Devenue une question ouverte.' ELSE comment || char(10) || 'Devenue une question ouverte.' END
WHERE status='pending' AND category IN ('Question ouverte','Question');
