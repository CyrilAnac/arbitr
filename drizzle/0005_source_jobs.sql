-- Sources déposées dans l'interface, traitées par le runner : transcription
-- d'un PDF (fichier en base64 dans source_job_parts) ou lecture d'un lien
-- (url, titre vide s'il vient de la page), puis cartes proposées si
-- propose=1. source : la source créée, dès que son texte est connu.
CREATE TABLE source_jobs (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  key_document INTEGER NOT NULL DEFAULT 0,
  propose INTEGER NOT NULL DEFAULT 1,
  file_name TEXT NOT NULL DEFAULT '',
  file_type TEXT NOT NULL CHECK(file_type IN ('text', 'pdf', 'link')),
  url TEXT NOT NULL DEFAULT '',
  source TEXT REFERENCES sources(id),
  requested TEXT NOT NULL,
  claim TEXT,
  claim_until TEXT,
  done_at TEXT,
  count INTEGER,
  error TEXT
);
--> statement-breakpoint
CREATE TABLE source_job_parts (
  job TEXT NOT NULL REFERENCES source_jobs(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY(job, position)
);
--> statement-breakpoint
CREATE INDEX source_jobs_project ON source_jobs(project, done_at);
