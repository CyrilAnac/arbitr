-- Dernier ticket exporté d'une fiche ({tool, ref, url, at}), écrit dans son
-- fichier Markdown pour que toute l'équipe le voie.
ALTER TABLE entries ADD COLUMN external_ticket TEXT;
--> statement-breakpoint
UPDATE entries SET external_ticket=(
  SELECT json_object('tool',t.external_tool,'ref',t.external_ref,'url',COALESCE(t.external_url,''),'at',t.exported_at)
  FROM ticket_exports t WHERE t.entry=entries.id AND t.exported_at IS NOT NULL
  ORDER BY t.exported_at DESC LIMIT 1
);
