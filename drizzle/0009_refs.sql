-- Identifiants courts : WIKI-<ref> pour une fiche du wiki (sauf le glossaire),
-- Q-<ref> pour une question. Attribués dans l'ordre, jamais changés.
ALTER TABLE entries ADD COLUMN ref INTEGER;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN ref INTEGER;
--> statement-breakpoint
-- Fiches déjà publiées : numérotées par date de première révision.
UPDATE entries SET ref=n.ref FROM (
  SELECT e.id, ROW_NUMBER() OVER (
    PARTITION BY e.project
    ORDER BY (SELECT MIN(r.at) FROM revisions r WHERE r.entry=e.id), e.rowid
  ) AS ref
  FROM entries e JOIN proposals p ON p.id=e.proposal
  WHERE e.wiki=1 AND p.category<>'Glossaire'
) AS n WHERE n.id=entries.id;
--> statement-breakpoint
UPDATE questions SET ref=n.ref FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY project ORDER BY created, rowid) AS ref FROM questions
) AS n WHERE n.id=questions.id;
--> statement-breakpoint
CREATE INDEX entries_ref ON entries(project, ref);
