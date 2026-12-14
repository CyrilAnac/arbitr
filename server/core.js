// Outils communs du serveur : réponses, erreurs, contrôles des champs, requêtes SQL.
export const json = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireThat(condition, message, status = 400) {
  if (!condition) throw new Problem(status, message);
}
export function str(value, label, max = 10000) {
  requireThat(
    typeof value === "string" && value.trim() && value.length <= max,
    "Champ incorrect : " + label,
  );
  return value.trim();
}
export function option(value, choices, label = "") {
  requireThat(
    choices.includes(value),
    "Valeur inconnue" +
      (label ? " pour " + label : "") +
      " : " +
      (typeof value === "string" ? "« " + value.slice(0, 80) + " »" : String(value)) +
      " (attendu : " +
      (choices.length
        ? choices.map((c) => (c === "" ? "vide" : c === null ? "absent" : "« " + c + " »")).join(", ")
        : "aucune valeur paramétrée") +
      ")",
  );
  return value;
}
// Requêtes sur la base (server/db.js) : sql() prépare une requête à exécuter
// (run) ou à passer à db.batch ; rows et first lisent directement.
export const sql = (db, query, ...args) => db.statement(query, ...args);
export const rows = (db, query, ...args) => db.all(query, ...args);
export const first = (db, query, ...args) => db.get(query, ...args);
// Le projet est celui du dépôt, fourni par le CLI (env.PROJECT).
export async function bootstrap(db, env) {
  requireThat(env.PROJECT?.id, "Projet arbitr non configuré.", 500);
  await sql(
    db,
    "INSERT OR IGNORE INTO projects(id,name) VALUES(?,?)",
    env.PROJECT.id,
    env.PROJECT.name,
  ).run();
}
export async function project(db, p) {
  requireThat(
    await first(db, "SELECT id FROM projects WHERE id=?", p),
    "Projet introuvable.",
    404,
  );
}
export const squash = (t) => String(t).replace(/\s+/g, " ").trim();
// Outil MCP dont tous les champs sont du texte (optional : facultatifs).
export function stringTool(name, description, fields, optional = []) {
  return {
    name,
    description,
    inputSchema: {
      type: "object",
      properties: Object.fromEntries(fields.map((k) => [k, { type: "string" }])),
      required: fields.filter((k) => !optional.includes(k)),
    },
  };
}
// Schéma d'entrée d'un outil, complété par les paramètres du projet (adapt).
export function toolSchema(tool, env, tags = []) {
  const schema = structuredClone(tool.inputSchema);
  tool.adapt?.(schema, env, tags);
  return schema;
}
