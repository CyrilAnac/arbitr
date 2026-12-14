-- Un seul projet par base, celui du dépôt : plus de table projects ni de
-- colonne project. L'état du runner passe dans la table runner (une ligne).
-- Les tables sont reconstruites (une colonne portant une clé étrangère ne se
-- supprime pas) ; les clés étrangères sont vérifiées à la fin de la migration.
CREATE TABLE runner (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  seen TEXT,
  name TEXT,
  agent TEXT,
  agent_error TEXT
);
--> statement-breakpoint
INSERT INTO runner(id,seen,name,agent,agent_error)
SELECT 1,runner_seen,runner_name,runner_agent,runner_agent_error FROM projects ORDER BY runner_seen DESC LIMIT 1;
--> statement-breakpoint
CREATE TABLE sources_new (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  transcript TEXT NOT NULL,
  url TEXT NOT NULL,
  created TEXT NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  key_document INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
INSERT INTO sources_new(id,title,transcript,url,created,fingerprint,key_document,kind)
SELECT id,title,transcript,url,created,fingerprint,key_document,kind FROM sources;
--> statement-breakpoint
DROP TABLE sources;
--> statement-breakpoint
ALTER TABLE sources_new RENAME TO sources;
--> statement-breakpoint
CREATE TABLE proposals_new (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL REFERENCES sources(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,
  quote TEXT NOT NULL,
  delivery TEXT NOT NULL,
  scope TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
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
  ai_error TEXT,
  stakeholders TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL DEFAULT '',
  maturity TEXT NOT NULL DEFAULT 'Réflexion',
  decided_at TEXT,
  archived_at TEXT,
  archive_reason TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
INSERT INTO proposals_new(id,source,title,body,category,quote,delivery,scope,status,target,base_rev,rev,created,
  review_token,origin,check_code,code_status,code_comment,checked_at,code_claim,code_claim_until,code_error,
  ai_requested,ai_review,ai_at,ai_claim,ai_claim_until,ai_error,stakeholders,priority,maturity,decided_at,
  archived_at,archive_reason,tags)
SELECT id,source,title,body,category,quote,delivery,scope,status,target,base_rev,rev,created,
  review_token,origin,check_code,code_status,code_comment,checked_at,code_claim,code_claim_until,code_error,
  ai_requested,ai_review,ai_at,ai_claim,ai_claim_until,ai_error,stakeholders,priority,maturity,decided_at,
  archived_at,archive_reason,tags FROM proposals;
--> statement-breakpoint
DROP TABLE proposals;
--> statement-breakpoint
ALTER TABLE proposals_new RENAME TO proposals;
--> statement-breakpoint
CREATE INDEX proposals_status ON proposals(status);
--> statement-breakpoint
CREATE INDEX proposals_code_jobs ON proposals(status)
  WHERE check_code = 1 AND code_status IS NULL AND code_error IS NULL;
--> statement-breakpoint
CREATE TABLE entries_new (
  id TEXT PRIMARY KEY,
  proposal TEXT NOT NULL REFERENCES proposals(id),
  rev INTEGER NOT NULL,
  wiki INTEGER NOT NULL,
  synced_rev INTEGER,
  external_ticket TEXT,
  ref INTEGER
);
--> statement-breakpoint
INSERT INTO entries_new(id,proposal,rev,wiki,synced_rev,external_ticket,ref)
SELECT id,proposal,rev,wiki,synced_rev,external_ticket,ref FROM entries;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
ALTER TABLE entries_new RENAME TO entries;
--> statement-breakpoint
CREATE INDEX entries_ref ON entries(ref);
--> statement-breakpoint
CREATE TABLE imports_new (
  fingerprint TEXT PRIMARY KEY,
  source TEXT NOT NULL REFERENCES sources(id),
  first_point TEXT NOT NULL REFERENCES proposals(id)
);
--> statement-breakpoint
INSERT INTO imports_new(fingerprint,source,first_point) SELECT fingerprint,source,first_point FROM imports;
--> statement-breakpoint
DROP TABLE imports;
--> statement-breakpoint
ALTER TABLE imports_new RENAME TO imports;
--> statement-breakpoint
CREATE TABLE comments_new (
  id TEXT PRIMARY KEY,
  entry TEXT REFERENCES entries(id),
  proposal TEXT REFERENCES proposals(id),
  rev INTEGER,
  author TEXT NOT NULL DEFAULT '',
  agent INTEGER NOT NULL DEFAULT 0 CHECK(agent IN (0, 1)),
  body TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT '',
  CHECK(entry IS NOT NULL OR proposal IS NOT NULL)
);
--> statement-breakpoint
INSERT INTO comments_new(id,entry,proposal,rev,author,agent,body,created)
SELECT id,entry,proposal,rev,author,agent,body,created FROM comments;
--> statement-breakpoint
DROP TABLE comments;
--> statement-breakpoint
ALTER TABLE comments_new RENAME TO comments;
--> statement-breakpoint
CREATE INDEX comments_entry ON comments(entry);
--> statement-breakpoint
CREATE INDEX comments_proposal ON comments(proposal);
--> statement-breakpoint
CREATE TABLE questions_new (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  asked_by TEXT NOT NULL DEFAULT '',
  asked_to TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '',
  source TEXT REFERENCES sources(id),
  quote TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'answered', 'dropped')),
  answer TEXT NOT NULL DEFAULT '',
  answered_at TEXT,
  answer_source TEXT REFERENCES sources(id),
  ref INTEGER,
  ai_requested TEXT,
  ai_hypothesis TEXT,
  ai_at TEXT,
  ai_claim TEXT,
  ai_claim_until TEXT,
  ai_error TEXT,
  entry TEXT REFERENCES entries(id),
  proposed_answer TEXT NOT NULL DEFAULT '',
  proposed_quote TEXT NOT NULL DEFAULT '',
  proposed_source TEXT REFERENCES sources(id),
  proposed_at TEXT,
  synced_rev INTEGER
);
--> statement-breakpoint
INSERT INTO questions_new(id,title,body,asked_by,asked_to,priority,source,quote,created,rev,status,answer,
  answered_at,answer_source,ref,ai_requested,ai_hypothesis,ai_at,ai_claim,ai_claim_until,ai_error,entry,
  proposed_answer,proposed_quote,proposed_source,proposed_at,synced_rev)
SELECT id,title,body,asked_by,asked_to,priority,source,quote,created,rev,status,answer,
  answered_at,answer_source,ref,ai_requested,ai_hypothesis,ai_at,ai_claim,ai_claim_until,ai_error,entry,
  proposed_answer,proposed_quote,proposed_source,proposed_at,synced_rev FROM questions;
--> statement-breakpoint
DROP TABLE questions;
--> statement-breakpoint
ALTER TABLE questions_new RENAME TO questions;
--> statement-breakpoint
CREATE INDEX questions_status ON questions(status);
--> statement-breakpoint
CREATE TABLE source_jobs_new (
  id TEXT PRIMARY KEY,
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
INSERT INTO source_jobs_new(id,title,kind,key_document,propose,file_name,file_type,url,source,requested,claim,
  claim_until,done_at,count,error)
SELECT id,title,kind,key_document,propose,file_name,file_type,url,source,requested,claim,
  claim_until,done_at,count,error FROM source_jobs;
--> statement-breakpoint
DROP TABLE source_jobs;
--> statement-breakpoint
ALTER TABLE source_jobs_new RENAME TO source_jobs;
--> statement-breakpoint
CREATE INDEX source_jobs_done ON source_jobs(done_at);
--> statement-breakpoint
CREATE TABLE ticket_exports_new (
  id TEXT PRIMARY KEY,
  entry TEXT REFERENCES entries(id),
  proposal TEXT NOT NULL REFERENCES proposals(id),
  created TEXT NOT NULL,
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
INSERT INTO ticket_exports_new(id,entry,proposal,created,claim,expires,external_tool,external_ref,external_url,
  exported_at,export_requested,export_error)
SELECT id,entry,proposal,created,claim,expires,external_tool,external_ref,external_url,
  exported_at,export_requested,export_error FROM ticket_exports;
--> statement-breakpoint
DROP TABLE ticket_exports;
--> statement-breakpoint
ALTER TABLE ticket_exports_new RENAME TO ticket_exports;
--> statement-breakpoint
CREATE INDEX ticket_exports_entry ON ticket_exports(entry, exported_at);
--> statement-breakpoint
CREATE INDEX ticket_exports_exported ON ticket_exports(exported_at);
--> statement-breakpoint
DROP TABLE projects;
