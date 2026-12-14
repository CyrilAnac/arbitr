-- Tags des questions : thèmes libres, comme ceux des cartes (liste JSON normalisée).
ALTER TABLE questions ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
