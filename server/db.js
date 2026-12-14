import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Les migrations accompagnent le paquet, quel que soit le dossier courant.
const migrations = new URL("../drizzle/", import.meta.url);

function open(filename) {
  const raw = new DatabaseSync(filename);
  raw.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)",
  );
  const files = readdirSync(migrations)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  // Base créée par une version antérieure au schéma actuel.
  const unknown = raw
    .prepare("SELECT name FROM migrations")
    .all()
    .filter((r) => !files.includes(r.name));
  if (unknown.length) {
    raw.close();
    throw new Error(
      "Base arbitr créée par une version antérieure incompatible : " +
        filename +
        ". Arrêter les processus arbitr de ce dépôt (interface et serveur MCP de l'agent), puis supprimer le dossier .arbitr/ ; le wiki publié sera relu depuis docs/arbitr.",
    );
  }
  for (const file of files) {
    // IMMEDIATE : un autre processus qui ouvre la même base attend son tour.
    raw.exec("BEGIN IMMEDIATE");
    try {
      if (!raw.prepare("SELECT name FROM migrations WHERE name=?").get(file)) {
        raw.exec(readFileSync(new URL(file, migrations), "utf8"));
        raw.prepare("INSERT INTO migrations VALUES(?)").run(file);
      }
      raw.exec("COMMIT");
    } catch (e) {
      raw.exec("ROLLBACK");
      throw e;
    }
  }
  return raw;
}

// Fichier actuellement sur le disque, ou null s'il n'existe plus.
const inode = (filename) => {
  try {
    return statSync(filename).ino;
  } catch {
    return null;
  }
};

// onReopen : appelé quand la base a été remplacée ou supprimée sur le disque
// (dossier .arbitr/ recréé) et qu'elle vient d'être rouverte.
export function database(filename, { onReopen } = {}) {
  const memory = filename === ":memory:";
  let raw = open(filename),
    ino = memory ? null : inode(filename);
  // Sans ce contrôle, un processus resté ouvert sur un fichier supprimé
  // continuerait d'y écrire sans que personne ne voie ces données.
  function current() {
    if (memory || inode(filename) === ino) return raw;
    try {
      raw.close();
    } catch {}
    mkdirSync(dirname(filename), { recursive: true });
    raw = open(filename);
    ino = inode(filename);
    onReopen?.();
    return raw;
  }
  // Requête préparée au moment de l'exécution : sur la base courante, et dans
  // la transaction d'un batch.
  const statement = (query, ...args) => ({
    run: () => ({ changes: current().prepare(query).run(...args).changes }),
    get: () => current().prepare(query).get(...args) ?? null,
    all: () => current().prepare(query).all(...args),
  });
  return {
    statement,
    run: (query, ...args) => statement(query, ...args).run(),
    get: (query, ...args) => statement(query, ...args).get(),
    all: (query, ...args) => statement(query, ...args).all(),
    // Tout ou rien : les requêtes s'exécutent dans une même transaction.
    batch(statements) {
      const db = current();
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((s) => s.run());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    close: () => raw.close(),
  };
}
