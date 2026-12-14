-- Tags d'une carte : thèmes libres (minuscules), qui regroupent les fiches d'un
-- même sujet, quel que soit leur type. Liste JSON, suit la version de la fiche.
ALTER TABLE proposals ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
