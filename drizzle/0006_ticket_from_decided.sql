-- Maturités : « Réflexion », « Décidé », « Implémenté ». « Prêt à implémenter »
-- était une décision assez précise pour un ticket : elle devient « Décidé ».
UPDATE proposals SET maturity='Décidé' WHERE maturity='Prêt à implémenter';
--> statement-breakpoint
-- Un ticket se crée depuis une fiche et part aussitôt : les tickets ouverts
-- sans export demandé (à retravailler, en attente) disparaissent, la fiche reste.
DELETE FROM ticket_exports WHERE exported_at IS NULL AND export_requested IS NULL
  AND (claim IS NULL OR expires <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
