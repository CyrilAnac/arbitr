-- Sources partagées par git (docs/arbitr/sources/) : texte entier, extraits
-- (passages cités par ses cartes et ses questions) ou locale.
-- received : texte reçu du dépôt plutôt que déposé ici ('full', 'excerpts'),
-- ou seulement la citation d'une fiche ou d'une question ('quote') ; NULL : déposée ici.
-- rev / synced_rev : révision des propriétés partagées, et dernière écrite dans le dépôt.
-- author : qui l'a déposée ; analyzed_at : dernières cartes proposées à partir d'elle.
ALTER TABLE sources ADD COLUMN sharing TEXT NOT NULL DEFAULT 'full' CHECK(sharing IN ('full', 'excerpts', 'local'));
--> statement-breakpoint
ALTER TABLE sources ADD COLUMN received TEXT CHECK(received IN ('full', 'excerpts', 'quote'));
--> statement-breakpoint
ALTER TABLE sources ADD COLUMN rev INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE sources ADD COLUMN synced_rev INTEGER;
--> statement-breakpoint
ALTER TABLE sources ADD COLUMN author TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sources ADD COLUMN analyzed_at TEXT;
--> statement-breakpoint
-- Réponses aux questions (déjà dans le fichier de la question) et sources du
-- jour des fiches créées dans le wiki (leur texte est celui des fiches) : locales.
UPDATE sources SET sharing='local' WHERE fingerprint LIKE 'question:%' OR fingerprint LIKE 'wiki:%';
--> statement-breakpoint
UPDATE sources SET sharing='local', received='quote' WHERE fingerprint LIKE 'repo:%';
--> statement-breakpoint
-- Sources déjà analysées, hors documents clés : leurs extraits.
UPDATE sources SET sharing='excerpts',
  analyzed_at=(SELECT MAX(created) FROM proposals WHERE source=sources.id AND origin IS NULL)
  WHERE sharing='full' AND EXISTS(SELECT 1 FROM proposals WHERE source=sources.id AND origin IS NULL) AND key_document=0;
--> statement-breakpoint
UPDATE sources SET analyzed_at=(SELECT MAX(created) FROM proposals WHERE source=sources.id AND origin IS NULL)
  WHERE analyzed_at IS NULL AND received IS NULL;
--> statement-breakpoint
-- Partage choisi au dépôt (vide : selon le dépôt, voir defaultSharing).
ALTER TABLE source_jobs ADD COLUMN sharing TEXT NOT NULL DEFAULT '';
