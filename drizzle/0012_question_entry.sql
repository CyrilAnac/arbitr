-- Fiche concernée par une question (souvent une fiche en réflexion que la
-- réponse permettra de décider). Facultative.
ALTER TABLE questions ADD COLUMN entry TEXT REFERENCES entries(id);
