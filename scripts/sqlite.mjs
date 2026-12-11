import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
// Les migrations accompagnent le paquet, quel que soit le dossier courant.
const migrations = new URL("../drizzle/", import.meta.url);
export function database(filename) {
  const raw = new DatabaseSync(filename);
  raw.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)",
  );
  const files = readdirSync(migrations)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  // Base créée par une version antérieure au schéma actuel.
  const unknown = raw
    .prepare("SELECT name FROM migrations")
    .all()
    .filter((r) => !files.includes(r.name));
  if (unknown.length)
    throw new Error(
      "Base arbitr créée par une version antérieure incompatible : " +
        filename +
        ". Supprimer le dossier .arbitr/ ; le wiki publié sera relu depuis docs/arbitr.",
    );
  for (const file of files) {
    if (raw.prepare("SELECT name FROM migrations WHERE name=?").get(file))
      continue;
    raw.exec("BEGIN");
    try {
      raw.exec(readFileSync(new URL(file, migrations), "utf8"));
      raw.prepare("INSERT INTO migrations VALUES(?)").run(file);
      raw.exec("COMMIT");
    } catch (e) {
      raw.exec("ROLLBACK");
      throw e;
    }
  }
  function prepared(query, args = []) {
    const stmt = raw.prepare(query);
    return {
      bind: (...args) => prepared(query, args),
      first: () => stmt.get(...args),
      all: () => ({ results: stmt.all(...args) }),
      run: () => ({ meta: { changes: stmt.run(...args).changes } }),
    };
  }
  return {
    prepare: prepared,
    batch(statements) {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((s) => s.run());
        raw.exec("COMMIT");
        return results;
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
    close: () => raw.close(),
  };
}
