// Commentaires d'une carte ou d'une fiche.
import { first, id, now, project, requireThat, rows, sql, str } from "./core.js";
import { agentOrigin } from "./questions.js";
import { me } from "./settings.js";

// Commentaires : fil d'une carte (proposal) ou d'une fiche (entry), écrit par
// un humain ou par un agent. Ils ne changent pas la fiche : pas de révision.
// Ceux d'une fiche sont publiés dans son fichier Markdown (cli/wiki-files.mjs).
export const commentText = (v) => {
  const text = typeof v === "string" ? v.trim() : "";
  requireThat(text, "Commentaire vide.");
  requireThat(text.length <= 8000, "Commentaire trop long (8000 caractères au plus).");
  return text;
};
export const commentRows = (db, p) =>
  rows(
    db,
    "SELECT id,entry,proposal,rev,author,agent,body,created FROM comments WHERE project=? ORDER BY created,rowid",
    p,
  );
// Fil d'une carte en texte, pour le runner et les tickets : ses commentaires et
// ceux de sa fiche (celle qu'elle révise ou qu'elle est devenue).
export const threadOf = (card, entry = `COALESCE(${card}.target,(SELECT e.id FROM entries e WHERE e.proposal=${card}.id))`) =>
  `(SELECT group_concat(line, char(10)) FROM (SELECT
  CASE WHEN c.author<>'' THEN c.author ELSE 'Sans nom' END || ' : ' || c.body AS line
  FROM comments c WHERE c.proposal=${card}.id OR c.entry=${entry} ORDER BY c.created,c.rowid))`;
// b : { entry } (fiche publiée, par id ou WIKI-<n>) ou { proposal } (carte à
// trancher), et body. Un agent signe « Agent ».
export async function addComment(db, p, b, env, agent = false) {
  await project(db, p);
  const body = commentText(b.body),
    time = now();
  let entry = null,
    proposal = null,
    rev = null;
  if (b.entry != null) {
    const key = str(b.entry, "fiche", 250).trim();
    const found = /^wiki-\d+$/i.test(key)
      ? await first(db, "SELECT id,rev FROM entries WHERE project=? AND wiki=1 AND ref=?", p, Number(key.slice(5)))
      : await first(db, "SELECT id,rev FROM entries WHERE project=? AND wiki=1 AND id=?", p, key);
    requireThat(found, "Fiche introuvable : " + key + ".", 404);
    [entry, rev] = [found.id, found.rev];
  } else {
    const found = await first(
      db,
      "SELECT id,status FROM proposals WHERE id=? AND project=?",
      str(b.proposal, "carte", 250),
      p,
    );
    requireThat(found, "Carte introuvable.", 404);
    requireThat(found.status === "pending", "Carte déjà tranchée : commenter la fiche du wiki.", 409);
    proposal = found.id;
  }
  const comment = {
    id: id(),
    entry,
    proposal,
    rev,
    author: agent ? agentOrigin : await me(db, env),
    agent: +agent,
    body,
    created: time,
  };
  await sql(
    db,
    "INSERT INTO comments(id,project,entry,proposal,rev,author,agent,body,created) VALUES(?,?,?,?,?,?,?,?,?)",
    comment.id,
    p,
    entry,
    proposal,
    rev,
    comment.author,
    comment.agent,
    body,
    time,
  ).run();
  return comment;
}
// Outils MCP des agents : définition et appel. a.project : le projet du dépôt.
export const tools = [
  {
    name: "add_comment",
    description:
      "Commenter une fiche du wiki (ou une carte encore à trancher) : le commentaire s'ajoute à son fil, signé « Agent », sans changer la fiche ni passer par l'arbitrage. Les commentaires d'une fiche sont publiés dans son fichier et rendus par read_wiki (comments).",
    inputSchema: {
      type: "object",
      properties: {
        fiche: { type: "string", description: "La fiche : son identifiant WIKI-<n> ou son id (read_wiki)." },
        card: { type: "string", description: "À la place de fiche : l'id d'une carte encore à trancher." },
        text: { type: "string", minLength: 1, maxLength: 8000, description: "Le commentaire, en français, autonome." },
      },
      required: ["text"],
    },
    run: async (db, a, env) => {
      requireThat(!a.card !== !a.fiche, "Indiquer fiche ou card.");
      const c = await addComment(db, a.project, a.card ? { proposal: a.card, body: a.text } : { entry: a.fiche, body: a.text }, env, true);
      return { id: c.id, fiche: a.fiche || undefined, card: a.card || undefined, revision: c.rev ?? undefined };
    },
  },
];
// Routes POST de l'interface : (db, projet, corps, env).
export const routes = {
  "/api/comments": addComment,
};
