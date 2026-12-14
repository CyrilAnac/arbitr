-- Fiche archivée : elle reste dans le wiki (et dans le dépôt), marquée comme
-- n'étant plus en vigueur. Archiver ou restaurer crée une révision ;
-- archived_at et archive_reason (motif, facultatif) suivent la version.
ALTER TABLE proposals ADD COLUMN archived_at TEXT;
--> statement-breakpoint
ALTER TABLE proposals ADD COLUMN archive_reason TEXT NOT NULL DEFAULT '';
