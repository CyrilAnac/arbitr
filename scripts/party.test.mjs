import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";

// Un projet avec des fiches dans tous les états : réflexion pour le client
// (deux), décidée, archivée, glossaire, réflexion pour l'équipe seule.
async function setup(t) {
  const env = testEnv(t);
  const { call, tool, state } = env;
  const lines = ["Relance après un délai.", "Export mensuel.", "Ancien import.", "Un dossier est un client.", "Tableau de bord.", "Signature <électronique>."];
  const point = (title, quote, category = "Règle métier", stakeholders = ["Client"], priority = "") => ({
    title,
    body: title + " : à préciser.\n\nDeuxième paragraphe.",
    category,
    quote,
    stakeholders,
    priority,
  });
  await tool("submit_proposals", {
    source: { title: "Atelier", transcript: lines.join("\n") },
    points: [
      point("Relance automatique", lines[0], "Règle métier", ["Client"], "P2"),
      point("Export mensuel", lines[1]),
      point("Import historique", lines[2]),
      point("Dossier", lines[3], "Glossaire", []),
      point("Tableau de bord", lines[4], "Fonctionnalité", ["Équipe"]),
      point("Signature <électronique>", lines[5], "Fonctionnalité", ["Client"], "P1"),
    ],
  });
  const maturity = { "Export mensuel": "Décidé" };
  for (const c of (await state()).proposals) await call("/api/review", { ...c, outcome: "wiki", maturity: maturity[c.title] ?? "Réflexion" });
  const fiche = async (title) => (await state()).entries.find((e) => e.title === title);
  const old = await fiche("Import historique");
  await call("/api/wiki/archive", { entry: old.entry_id, base_rev: old.entry_rev, archived: true, reason: "Abandonné." });
  const ask = (title, more = {}) => call("/api/questions/open", { title, asked_to: "Client", ...more });
  await ask("Combien de jours avant la relance ?", { body: "Le devis ne le dit pas.", entry: (await fiche("Relance automatique")).entry_id, asked_by: "Équipe", priority: "P1" });
  await ask("Quel format pour l'export ?", { entry: (await fiche("Export mensuel")).entry_id });
  await ask("Qui valide les accès ?");
  await ask("Question à l'équipe", { asked_to: "Équipe" });
  const closed = await ask("Question déjà close ?");
  const rev = (await state()).questions.find((q) => q.id === closed.id).rev;
  await call("/api/questions/status", { id: closed.id, rev, status: "dropped" });
  return { ...env, fiche };
}

test("document d'une partie prenante : ses questions ouvertes et ses fiches en réflexion", async (t) => {
  const { call, tool, fiche } = await setup(t);
  const d = await call("/api/party?name=Client");
  assert.deepEqual([d.party, d.fiches, d.questions], ["Client", 2, 3]);
  assert.match(d.file, /^projet-test-client-\d{4}-\d{2}-\d{2}\.html$/);
  const ref = async (title) => "WIKI-" + (await fiche(title)).ref;
  const md = d.markdown;
  // Fiches par priorité, texte complet ; la question d'une fiche listée vient sous elle.
  const order = [
    "## Pistes en réflexion",
    "### " + (await ref("Signature <électronique>")) + " · Signature <électronique>",
    "**Votre avis :**",
    "### " + (await ref("Relance automatique")) + " · Relance automatique",
    "Relance automatique : à préciser.\n\nDeuxième paragraphe.",
    "#### Q-1 · Combien de jours avant la relance ?",
    "Le devis ne le dit pas.",
    "## Autres questions",
    "### Q-2 · Quel format pour l'export ?",
    "À propos de : " + (await ref("Export mensuel")) + " · Export mensuel",
    "### Q-3 · Qui valide les accès ?",
  ];
  let at = -1;
  for (const part of order) {
    const i = md.indexOf(part, at + 1);
    assert.ok(i > at, "attendu dans l'ordre : " + part + "\n\n" + md);
    at = i;
  }
  // Ni décidée, ni archivée, ni glossaire, ni autre partie prenante, ni question close.
  for (const absent of ["### " + (await ref("Export mensuel")), "Import historique", "Dossier", "Tableau de bord", "Question à l'équipe", "Question déjà close"])
    assert.ok(!md.includes(absent), "absent attendu : " + absent);
  // Rien d'interne : origine, priorité.
  assert.doesNotMatch(md, /Équipe|P1|P2|Priorité|Agent/);
  // HTML autonome, échappé, même contenu.
  assert.match(d.html, /^<!DOCTYPE html>/);
  assert.match(d.html, /<h3>WIKI-\d+ · Signature &lt;électronique&gt;<\/h3>/);
  assert.match(d.html, /<p>Relance automatique : à préciser.<\/p><p>Deuxième paragraphe.<\/p>/);
  assert.match(d.html, /<h4>Q-1 · Combien de jours avant la relance \?<\/h4>/);
  assert.doesNotMatch(d.html, /<électronique>/);

  // Autre partie prenante : ses seuls points ; aucun : document vide.
  const team = await call("/api/party?name=" + encodeURIComponent("Équipe"));
  assert.deepEqual([team.fiches, team.questions], [1, 1]);
  assert.match(team.markdown, /Tableau de bord/);
  const none = await call("/api/party?name=Inconnu");
  assert.deepEqual([none.fiches, none.questions], [0, 0]);
  assert.match(none.markdown, /Aucun point en attente\./);
  await call("/api/party", undefined, 400);

  // Même document pour un agent, en Markdown.
  const agent = await tool("party_document", { party: "Client" });
  assert.equal(agent.markdown, md);
  assert.equal(agent.html, undefined);
  await tool("party_document", {}, true);
  const listed = await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.match(listed.result.tools.find((x) => x.name === "party_document").inputSchema.properties.party.description, /Client, Équipe/);
  const init = await call("/mcp", { jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.match(init.result.instructions, /party_document/);
  assert.match(init.result.instructions, /WIKI-<n> désigne cette fiche, Q-<n> cette question/);
});

test("réponse de la partie prenante : les identifiants cités sont recoupés", async (t) => {
  const { tool, state, fiche } = await setup(t);
  const idea = await fiche("Relance automatique");
  const wiki = "WIKI-" + idea.ref;
  const transcript = `Re: Points à trancher\n\n${wiki} : d'accord, relance après 7 jours.\nQ-1 : 7 jours.\nQ-3 : le responsable informatique.`;
  const source = { title: "Réponse du client", transcript };
  // Réponse rattachée à une autre question que celle que cite l'extrait : refusée.
  await tool("submit_proposals", { source, answers: [{ question: "Q-2", answer: "7 jours.", quote: "Q-1 : 7 jours." }] }, true);
  // Révision d'une autre fiche que celle que cite l'extrait : refusée.
  const other = await fiche("Signature <électronique>");
  const revision = (target, base_rev) => ({
    title: "Relance automatique",
    body: "Relance après 7 jours.",
    category: "Règle métier",
    maturity: "Décidé",
    quote: wiki + " : d'accord, relance après 7 jours.",
    target,
    base_rev,
  });
  await tool("submit_proposals", { source, points: [revision(other.entry_id, other.entry_rev)] }, true);
  assert.equal((await state()).sources.length, 1);
  // Bons identifiants : révision par WIKI-<n>, réponses proposées.
  const r = await tool("submit_proposals", {
    source,
    points: [revision(wiki, idea.entry_rev)],
    answers: [
      { question: "Q-1", answer: "7 jours.", quote: "Q-1 : 7 jours." },
      { question: "Q-3", answer: "Le responsable informatique.", quote: "le responsable informatique" },
    ],
  });
  assert.deepEqual([r.count, r.answers], [1, 2]);
  const s = await state();
  assert.equal(s.proposals.find((x) => x.status === "pending").target, idea.entry_id);
  assert.equal(s.questions.find((q) => q.ref === 1).proposed_answer, "7 jours.");
});
