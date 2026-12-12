-- Propriétés des cartes. category reste le type de l'information ; version
-- devient la livraison, qui n'a de sens que pour un périmètre « Inclus ».
ALTER TABLE proposals RENAME COLUMN version TO delivery;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN stakeholders TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN priority TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN maturity TEXT NOT NULL DEFAULT 'Réflexion';
--> statement-breakpoint
-- Moment où la carte a quitté sa pile (wiki, tickets ou écartée).
ALTER TABLE proposals ADD COLUMN decided_at TEXT;
--> statement-breakpoint
UPDATE proposals SET scope='Non inclus' WHERE scope='Hors devis';
--> statement-breakpoint
UPDATE proposals SET maturity=CASE WHEN ticket=1 THEN 'Prêt à implémenter' ELSE 'Décidé' END
WHERE status='approved';
--> statement-breakpoint
UPDATE proposals SET decided_at=created WHERE status<>'pending';
--> statement-breakpoint
-- Catégorie de la source (réunion, document client…), parmi celles des paramètres.
ALTER TABLE sources ADD COLUMN kind TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
-- Révisions publiées de chaque fiche, pour le journal des modifications.
-- origin : arbitrage (carte validée), wiki (créée dans le wiki), repo (dépôt).
CREATE TABLE revisions (
  entry TEXT NOT NULL REFERENCES entries(id),
  rev INTEGER NOT NULL,
  proposal TEXT NOT NULL REFERENCES proposals(id),
  origin TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY(entry, rev)
);
--> statement-breakpoint
INSERT INTO revisions(entry,rev,proposal,origin,at)
SELECT e.id,e.rev,e.proposal,CASE WHEN p.origin='repo' THEN 'repo' ELSE 'arbitrage' END,p.created
FROM entries e JOIN proposals p ON p.id=e.proposal WHERE p.wiki=1;
--> statement-breakpoint
-- Préférences de cette machine, non partagées : nom de l'arbitre.
CREATE TABLE local_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
