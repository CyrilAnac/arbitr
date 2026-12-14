-- Note d'arbitrage (proposals.comment) : remplacée par les commentaires, elle
-- disparaît, avec les commentaires qui en avaient été repris (sans date).
DELETE FROM comments WHERE created='';
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN comment;
--> statement-breakpoint
-- Destination choisie sur la carte (wiki, ticket) : la sortie d'une carte se
-- décide en la tranchant (wiki, wiki + ticket, écartée), sans être gardée.
ALTER TABLE proposals DROP COLUMN wiki;
--> statement-breakpoint
ALTER TABLE proposals DROP COLUMN ticket;
