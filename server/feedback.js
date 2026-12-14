// Retours sur arbitr, publiés en issues.
import { first, option, str } from "./core.js";

// Retours sur arbitr (pas sur le projet) : une issue publique dans le dépôt
// d'arbitr. send=false donne le texte exact et les issues proches ; l'envoi
// passe par gh (env.FEEDBACK), sinon par un lien de création pré-rempli.
const feedbackKinds = ["Bug", "Suggestion", "Remarque"];
const feedbackOrigins = { agent: "agent (Claude Code)", ui: "interface d'arbitr" };
export async function feedback(db, p, b, env, origin) {
  const kind = option(b.kind, feedbackKinds, "type de retour");
  const title = str(b.title, "titre", 200);
  const description = str(b.description, "description", 8000);
  const extra = (k, label) => (b[k] ? str(b[k], label, 4000) : "");
  const sections = [
    ["Étapes", extra("steps", "étapes")],
    ["Attendu", extra("expected", "attendu")],
    ["Constaté", extra("actual", "constaté")],
  ].filter(([, v]) => v);
  const project_ = await first(db, "SELECT runner_agent FROM projects WHERE id=?", p);
  const technical = env.FEEDBACK ? await env.FEEDBACK.context() : {};
  const ui = b.context && typeof b.context === "object" ? b.context : {};
  const context = [
    ["arbitr", technical.arbitr],
    ["Node", technical.node],
    ["Système", technical.os],
    ["Agent", project_?.runner_agent],
    ["Vue", typeof ui.view === "string" ? ui.view.slice(0, 80) : ""],
    ["Navigateur", typeof ui.browser === "string" ? ui.browser.slice(0, 300) : ""],
    ["Envoyé depuis", feedbackOrigins[origin]],
  ].filter(([, v]) => v);
  const issue = {
    title: "[" + kind + "] " + title,
    body: [
      description,
      ...sections.map(([k, v]) => "### " + k + "\n\n" + v),
      "### Contexte\n\n" + context.map(([k, v]) => "- " + k + " : " + v).join("\n"),
    ].join("\n\n"),
  };
  const repo = (env.FEEDBACK && (await env.FEEDBACK.repo())) || "CyrilAnac/arbitr";
  // Lien de création pré-rempli ; le contenu est raccourci pour tenir dans une URL.
  const params = new URLSearchParams({
    title: issue.title,
    body: issue.body.length > 6000 ? issue.body.slice(0, 6000) + "\n\n…" : issue.body,
  });
  const manual_url = "https://github.com/" + repo + "/issues/new?" + params;
  if (b.send !== true) {
    let similar = [];
    try {
      similar = env.FEEDBACK ? await env.FEEDBACK.similar(title) : [];
    } catch {}
    return { issue, repo, public: true, similar, manual_url };
  }
  const sent = env.FEEDBACK ? await env.FEEDBACK.create(issue) : { reason: "Envoi direct indisponible ici." };
  return sent.url
    ? { sent: true, url: sent.url, repo }
    : { sent: false, reason: sent.reason, manual_url, repo };
}
// Outils MCP des agents : définition et appel. a.project : le projet du dépôt.
export const tools = [
  {
    name: "report_arbitr_feedback",
    description:
      "Remonter au développeur d'arbitr une remarque, une suggestion ou un problème sur arbitr lui-même (son interface, ses outils, ses consignes), jamais sur le projet. Crée une issue publique sur GitHub. send=false : texte exact de l'issue (contexte technique joint) et issues proches, à montrer à l'utilisateur ; send=true seulement après son accord explicite sur ce texte. Si l'envoi direct échoue, manual_url permet de créer l'issue soi-même.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["Bug", "Suggestion", "Remarque"] },
        title: { type: "string", description: "Résumé court, sans contenu du projet." },
        description: {
          type: "string",
          description:
            "Le retour, formulé de façon générique : pas de contenu du projet (sources, cartes, noms de clients ou de personnes) sans accord explicite de l'utilisateur.",
        },
        steps: { type: "string", description: "Bug : étapes pour le reproduire." },
        expected: { type: "string", description: "Bug : comportement attendu." },
        actual: { type: "string", description: "Bug : comportement constaté, message d'erreur compris." },
        send: { type: "boolean", description: "false pour l'aperçu, true pour créer l'issue après accord." },
      },
      required: ["kind", "title", "description", "send"],
    },
    run: (db, a, env) => feedback(db, a.project, a, env, "agent"),
  },
];
// Routes POST de l'interface : (db, projet, corps, env).
export const routes = {
  "/api/feedback": (db, p, b, env) => feedback(db, p, b, env, "ui"),
};
