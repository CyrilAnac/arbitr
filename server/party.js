// Document pour une partie prenante : ses questions ouvertes et les fiches en
// réflexion qui la concernent, à lui envoyer (mail, document partagé). Les
// identifiants (Q-<n>, WIKI-<n>) permettent de rattacher sa réponse, déposée
// ensuite comme une source, aux bons points.
import { partyItems, questionRef, wikiRef } from "../shared/model.js";
import { now, project, rows, str } from "./core.js";
import { bookQuery } from "./fiches.js";
import { questionRows } from "./questions.js";
import { settings } from "./settings.js";

const escape = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Texte libre en paragraphes : ligne vide entre deux paragraphes, retour à la ligne gardé.
const paragraphs = (text) =>
  String(text ?? "")
    .trim()
    .split(/\n\s*\n/)
    .filter((x) => x.trim())
    .map((x) => "<p>" + escape(x.trim()).replace(/\n/g, "<br>") + "</p>")
    .join("");
const slug = (v) =>
  String(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "document";
const named = (ref, title) => (ref ? ref + " · " : "") + title;

const style = `body{font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2328;max-width:46rem;margin:2.5rem auto;padding:0 1.5rem}
h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.25rem;margin:2.5rem 0 1rem;padding-bottom:.3rem;border-bottom:1px solid #d0d7de}
h3{font-size:1.1rem;margin:2rem 0 .4rem}h4{font-size:1rem;margin:1.4rem 0 .3rem}
.meta{color:#59636e;margin:.2rem 0 .8rem}.answer{border-left:3px solid #d0d7de;padding-left:.8rem;min-height:2.6rem}
section{break-inside:avoid}@media print{body{margin:0;max-width:none}}`;

// Document de la partie prenante, en HTML autonome (fichier, presse-papiers)
// et en Markdown (agents, texte brut).
export async function partyDocument(db, p, b, env) {
  await project(db, p);
  const party = str(b.party, "partie prenante", 250);
  const [entries, questions] = await Promise.all([rows(db, bookQuery, p), questionRows(db, p)]);
  const { fiches, questions: asked } = partyItems({ entries, questions, priorities: settings(env).priorities }, party);
  const byId = new Map(entries.map((e) => [e.entry_id, e]));
  const listed = new Set(fiches.map((e) => e.entry_id));
  const under = (e) => asked.filter((q) => q.entry === e.entry_id);
  const others = asked.filter((q) => !listed.has(q.entry));
  const name = env.PROJECT?.name || p;
  const time = new Date(now());
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(time);
  const title = "Points à trancher – " + name;
  const counts = [
    fiches.length && fiches.length + (fiches.length > 1 ? " pistes en réflexion" : " piste en réflexion"),
    asked.length && asked.length + (asked.length > 1 ? " questions" : " question"),
  ].filter(Boolean);
  const intro = counts.length
    ? counts.join(" et ") +
      ". Vous pouvez répondre sous chaque point, ou en citant son identifiant (" +
      [fiches[0] && wikiRef(fiches[0].ref), asked[0] && questionRef(asked[0].ref)].filter(Boolean).join(", ") +
      ")."
    : "Aucun point en attente.";
  // Une fiche qui n'est pas dans le document (décidée, autre partie prenante) :
  // rappelée en contexte de la question.
  const about = (q) => {
    const e = q.entry && byId.get(q.entry);
    return e ? named(wikiRef(e.ref), e.title) : "";
  };

  const md = [];
  const html = [];
  md.push("# " + title, "", "Pour : " + party + " · " + date, "", intro);
  html.push("<h1>" + escape(title) + "</h1>", '<p class="meta">Pour : ' + escape(party) + " · " + escape(date) + "</p>", "<p>" + escape(intro) + "</p>");
  const question = (q, level) => {
    const heading = named(questionRef(q.ref), q.title),
      context = about(q);
    md.push("", "#".repeat(level) + " " + heading, "");
    if (q.body) md.push(q.body.trim(), "");
    if (context && !listed.has(q.entry)) md.push("À propos de : " + context, "");
    md.push("**Réponse :**", "");
    html.push(
      "<section><h" + level + ">" + escape(heading) + "</h" + level + ">" +
        paragraphs(q.body) +
        (context && !listed.has(q.entry) ? '<p class="meta">À propos de : ' + escape(context) + "</p>" : "") +
        '<p class="answer"><strong>Réponse :</strong> </p></section>',
    );
  };
  if (fiches.length) {
    md.push("", "## Pistes en réflexion");
    html.push("<h2>Pistes en réflexion</h2>");
    for (const e of fiches) {
      const heading = named(wikiRef(e.ref), e.title);
      md.push("", "### " + heading, "", "_" + e.category + "_", "", e.body.trim());
      html.push("<h3>" + escape(heading) + '</h3><p class="meta">' + escape(e.category) + "</p>" + paragraphs(e.body));
      const list = under(e);
      if (list.length) for (const q of list) question(q, 4);
      else {
        md.push("", "**Votre avis :**", "");
        html.push('<p class="answer"><strong>Votre avis :</strong> </p>');
      }
    }
  }
  if (others.length) {
    md.push("", "## " + (fiches.length ? "Autres questions" : "Questions"));
    html.push("<h2>" + (fiches.length ? "Autres questions" : "Questions") + "</h2>");
    for (const q of others) question(q, 3);
  }
  const file = [slug(name), slug(party), time.toISOString().slice(0, 10)].join("-") + ".html";
  return {
    party,
    title,
    questions: asked.length,
    fiches: fiches.length,
    file,
    markdown: md.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n",
    html:
      '<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      escape(title + " – " + party) +
      "</title><style>" +
      style +
      "</style></head><body>" +
      html.join("") +
      "</body></html>\n",
  };
}

// Outil MCP des agents : le document en Markdown, à transmettre à l'utilisateur.
export const tools = [
  {
    name: "party_document",
    description:
      "Préparer le document à envoyer à une partie prenante (client, équipe…) : les questions ouvertes qui lui sont posées et les fiches en réflexion qui la concernent, avec leurs identifiants (Q-<n>, WIKI-<n>) et un emplacement de réponse, en Markdown. Sans le contexte interne (origine, priorité, hypothèses, commentaires). Sa réponse se dépose ensuite comme une source.",
    inputSchema: {
      type: "object",
      properties: { party: { type: "string", description: "La partie prenante destinataire." } },
      required: ["party"],
    },
    adapt(schema, env) {
      const set = settings(env);
      if (set.stakeholders.length) schema.properties.party.description += " Parties prenantes paramétrées : " + set.stakeholders.join(", ") + ".";
    },
    run: async (db, a, env) => {
      const { html, file, ...doc } = await partyDocument(db, a.project, a, env);
      return doc;
    },
  },
];
// Route GET de l'interface : /api/party?name=…
export const reads = {
  "/api/party": (db, p, url, env) => partyDocument(db, p, { party: url.searchParams.get("name") }, env),
};
