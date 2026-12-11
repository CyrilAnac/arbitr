CREATE TABLE transcript_parts (
  source TEXT NOT NULL REFERENCES sources(id),
  position INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY(source, position)
);
