-- Commentaires : fil de discussion d'une carte ou d'une fiche, écrit par un
-- humain (author : son nom) ou par un agent (agent=1). Ils remplacent la note
-- d'arbitrage (proposals.comment, qui ne sert plus qu'aux anciennes versions).
-- Une carte garde ses commentaires (proposal) ; quand elle entre dans le wiki,
-- ils rejoignent le fil de la fiche (entry), publié dans son fichier Markdown.
-- rev : révision de la fiche à laquelle le commentaire se rapporte.
-- created vide : note d'arbitrage reprise d'une version antérieure, sans date.
CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  entry TEXT REFERENCES entries(id),
  proposal TEXT REFERENCES proposals(id),
  rev INTEGER,
  author TEXT NOT NULL DEFAULT '',
  agent INTEGER NOT NULL DEFAULT 0 CHECK(agent IN (0, 1)),
  body TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT '',
  CHECK(entry IS NOT NULL OR proposal IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX comments_entry ON comments(entry);
--> statement-breakpoint
CREATE INDEX comments_proposal ON comments(proposal);
--> statement-breakpoint
-- Note de la version courante d'une fiche : son identifiant ne dépend que de la
-- fiche, pour que chaque poste reprenne la même (elle est aussi lue dans le
-- fichier Markdown, sous le même identifiant).
INSERT INTO comments(id,project,entry,proposal,rev,author,agent,body,created)
SELECT 'note-' || e.id,e.project,e.id,NULL,NULL,'',0,trim(p.comment,' '||char(9)||char(10)||char(13)),''
FROM entries e JOIN proposals p ON p.id=e.proposal WHERE trim(p.comment,' '||char(9)||char(10)||char(13))<>'';
--> statement-breakpoint
-- Note d'une carte pas encore dans le wiki (à trancher ou écartée), sauf une
-- mise à jour qui ne fait que reprendre la note de la fiche.
INSERT INTO comments(id,project,entry,proposal,rev,author,agent,body,created)
SELECT 'note-' || p.id,p.project,NULL,p.id,NULL,'',0,trim(p.comment,' '||char(9)||char(10)||char(13)),COALESCE(p.decided_at,p.created)
FROM proposals p WHERE trim(p.comment,' '||char(9)||char(10)||char(13))<>'' AND p.status<>'approved'
AND NOT EXISTS(
  SELECT 1 FROM entries e JOIN proposals c ON c.id=e.proposal WHERE e.id=p.target
  AND trim(c.comment,' '||char(9)||char(10)||char(13))=trim(p.comment,' '||char(9)||char(10)||char(13))
);
