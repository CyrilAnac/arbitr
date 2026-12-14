-- Types : Fonctionnalité, Règle métier, Décision projet, Glossaire, Question
-- ouverte. « Décision métier » devient « Règle métier », « Question »
-- devient « Question ouverte ».
UPDATE proposals SET category='Règle métier' WHERE category='Décision métier';
--> statement-breakpoint
UPDATE proposals SET category='Question ouverte' WHERE category='Question';
--> statement-breakpoint
-- Propriétés sans objet pour le type : vides.
UPDATE proposals SET maturity='', scope='', delivery='À définir' WHERE category IN ('Glossaire','Question ouverte');
--> statement-breakpoint
UPDATE proposals SET priority='', stakeholders='[]' WHERE category='Glossaire';
