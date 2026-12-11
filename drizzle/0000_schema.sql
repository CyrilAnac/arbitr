-- Projet du dépôt. runner_* : dernier signe de vie du runner qui exécute les
-- travaux lancés depuis l'interface.
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  runner_seen TEXT,
  runner_name TEXT
);
--> statement-breakpoint
-- Sources déposées par les agents : transcriptions, documents client.
-- Au-delà de 128 Kio, le texte est découpé dans transcript_parts.
CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  transcript TEXT NOT NULL,
  url TEXT NOT NULL,
  created TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  key_document INTEGER NOT NULL DEFAULT 0,
  UNIQUE(project, fingerprint)
);
--> statement-breakpoint
CREATE TABLE transcript_parts (
  source TEXT NOT NULL REFERENCES sources(id),
  position INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY(source, position)
);
--> statement-breakpoint
-- Cartes proposées puis tranchées. target/base_rev : révision d'une fiche.
-- origin='repo' : retouche faite à la main dans docs/arbitr.
CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  source TEXT NOT NULL REFERENCES sources(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,
  quote TEXT NOT NULL,
  version TEXT NOT NULL,
  scope TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  wiki INTEGER NOT NULL DEFAULT 1,
  ticket INTEGER NOT NULL DEFAULT 0,
  target TEXT,
  base_rev INTEGER,
  rev INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL,
  review_token TEXT,
  origin TEXT,
  -- Vérification du code.
  check_code INTEGER NOT NULL DEFAULT 0 CHECK(check_code IN (0, 1)),
  code_status TEXT CHECK(code_status IN ('Pas implémenté', 'Partiellement', 'Déjà fait', 'Écart')),
  code_comment TEXT,
  checked_at TEXT,
  code_claim TEXT,
  code_claim_until TEXT,
  code_error TEXT,
  -- Commentaire IA.
  ai_requested TEXT,
  ai_review TEXT,
  ai_at TEXT,
  ai_claim TEXT,
  ai_claim_until TEXT,
  ai_error TEXT
);
--> statement-breakpoint
CREATE INDEX proposals_project ON proposals(project, status);
--> statement-breakpoint
CREATE INDEX proposals_code_jobs ON proposals(project, status)
  WHERE check_code = 1 AND code_status IS NULL AND code_error IS NULL;
--> statement-breakpoint
-- Fiches du wiki : la carte validée qui en donne la version courante.
-- synced_rev : dernière révision écrite dans docs/arbitr.
CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL REFERENCES projects(id),
  proposal TEXT NOT NULL REFERENCES proposals(id),
  rev INTEGER NOT NULL,
  wiki INTEGER NOT NULL,
  synced_rev INTEGER
);
--> statement-breakpoint
-- Imports déjà reçus, pour qu'un même lot ne crée pas de doublons.
CREATE TABLE imports (
  project TEXT NOT NULL REFERENCES projects(id),
  fingerprint TEXT NOT NULL,
  source TEXT NOT NULL REFERENCES sources(id),
  first_point TEXT NOT NULL REFERENCES proposals(id),
  PRIMARY KEY(project, fingerprint)
);
--> statement-breakpoint
-- Tickets à exporter vers l'outil de suivi de l'équipe.
CREATE TABLE ticket_exports (
  id TEXT PRIMARY KEY REFERENCES proposals(id),
  project TEXT NOT NULL REFERENCES projects(id),
  claim TEXT,
  expires TEXT,
  external_tool TEXT,
  external_ref TEXT,
  external_url TEXT,
  exported_at TEXT,
  export_requested TEXT,
  export_error TEXT
);
--> statement-breakpoint
CREATE INDEX ticket_exports_project ON ticket_exports(project, exported_at);
