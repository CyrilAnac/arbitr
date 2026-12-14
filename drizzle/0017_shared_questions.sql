-- Questions partagées par git, une par fichier dans le dossier du wiki
-- (questions/) : révision écrite dans le dépôt, comme pour les fiches.
ALTER TABLE questions ADD COLUMN synced_rev INTEGER;
