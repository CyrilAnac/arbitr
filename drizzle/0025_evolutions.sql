-- Périmètre : « Inclus » ou « Évolution » (demande d'évolution de la
-- plateforme, pas encore facturée). « Non inclus » et « À préciser »
-- deviennent des évolutions au jalon « À préciser » ; la livraison ne vaut que
-- pour « Inclus ».
ALTER TABLE proposals ADD COLUMN milestone TEXT NOT NULL DEFAULT 'À préciser';
--> statement-breakpoint
UPDATE proposals SET scope='Évolution', delivery='À définir' WHERE scope IN ('À préciser', 'Non inclus');
