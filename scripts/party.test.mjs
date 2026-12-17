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
    maturity: "Décidé", scope: "Inclus",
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

test("document des points choisis : une question emporte sa fiche", async (t) => {
  const { call, tool, fiche } = await setup(t);
  const idea = "WIKI-" + (await fiche("Relance automatique")).ref,
    sign = "WIKI-" + (await fiche("Signature <électronique>")).ref,
    decided = "WIKI-" + (await fiche("Export mensuel")).ref;
  const pick = (items) => call("/api/party?name=Client&items=" + encodeURIComponent(items.join(",")));
  // Q-1 seule : sa fiche vient en contexte, sans « Votre avis » ; rien d'autre.
  const one = await pick(["q-1"]);
  assert.deepEqual([one.items, one.fiches, one.questions], [[idea, "Q-1"], 1, 1]);
  assert.match(one.markdown, new RegExp("### " + idea + " · Relance automatique[\\s\\S]*#### Q-1 · "));
  assert.doesNotMatch(one.markdown, /Votre avis|Signature|Q-2|Q-3/);
  // Une fiche seule : sans ses questions, avec « Votre avis ».
  const alone = await pick([sign, "Q-3"]);
  assert.deepEqual(alone.items, [sign, "Q-3"]);
  assert.match(alone.markdown, /Signature <électronique>[\s\S]*\*\*Votre avis :\*\*[\s\S]*## Autres questions[\s\S]*### Q-3 · /);
  // Refus : point d'une autre partie prenante, fiche décidée, inconnu, liste vide.
  for (const items of [["Q-4"], [decided], ["Q-99"], ["Q-5"]])
    assert.match((await call("/api/party?name=Client&items=" + items[0], undefined, 400)).error, new RegExp(items[0] + "\\.$"));
  await call("/api/party?name=Client&items=", undefined, 400);
  // Agents : même choix, mêmes refus.
  assert.deepEqual((await tool("party_document", { party: "Client", items: ["Q-1"] })).items, [idea, "Q-1"]);
  await tool("party_document", { party: "Client", items: ["Q-4"] }, true);
  await tool("party_document", { party: "Client", items: "Q-1" }, true);
});

test("document téléchargé : un champ par point, et le fichier des réponses revient en source", async (t) => {
  const { call, tool, state, runner, fiche } = await setup(t);
  const idea = "WIKI-" + (await fiche("Relance automatique")).ref;
  const d = await call("/api/party?name=Client");
  // Page à remplir : un champ par question, et par fiche sans question ; le document à coller n'en a pas.
  const fields = [...d.page.matchAll(/<textarea id="r-([^"]+)" data-ref="([^"]+)" data-title="([^"]*)"/g)].map((m) => m[2]);
  assert.deepEqual(fields.sort(), [...d.items.filter((x) => x !== idea)].sort());
  assert.match(d.page, /data-title="Signature &lt;électronique&gt;"/);
  assert.match(d.page, /<script>[\s\S]*Enregistrer mes réponses|Enregistrer mes réponses[\s\S]*<script>/);
  assert.match(d.page, /data-file="reponses-projet-test-client-\d{4}-\d{2}-\d{2}\.txt"/);
  const heading = d.page.match(/data-heading="([^"]+)"/)[1].replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  assert.match(heading, /^Réponses de Client au document « Points à trancher – Projet test » du \d+ \S+ \d{4}$/);
  assert.doesNotMatch(d.html, /<textarea|<script/);
  assert.doesNotMatch(d.markdown, /Enregistrer/);

  // Fichier rempli par le client, tel que la page le produit (Q-5 : classée sans suite ; Q-9 : inconnue).
  const text = [
    heading,
    "",
    "## Q-1 · Combien de jours avant la relance ?",
    "",
    "Sept jours ouvrés.\nPas de relance le week-end.",
    "",
    "## " + idea + " · Relance automatique",
    "",
    "D'accord sur le principe.",
    "",
    "## Q-3 · Qui valide les accès ?",
    "",
    "Le responsable informatique (voir Q-1).",
    "",
    "## Q-5 · Question déjà close ?",
    "",
    "Oui.",
    "",
    "## Q-9 · Inconnue",
    "",
    "Rien.",
    "",
  ].join("\n");
  const up = await call("/api/sources/upload", { title: "Réponses EuroCRM", text, file_name: "reponses.txt" });
  assert.deepEqual([up.job, up.answers], [null, 2]);
  let s = await state();
  const q = (n) => s.questions.find((x) => x.ref === n);
  assert.deepEqual(
    [q(1).proposed_answer, q(1).proposed_quote, q(1).proposed_source, q(1).status],
    ["Sept jours ouvrés.\nPas de relance le week-end.", "Sept jours ouvrés.\nPas de relance le week-end.", up.source, "open"],
  );
  assert.equal(q(3).proposed_answer, "Le responsable informatique (voir Q-1).");
  assert.equal(q(5).proposed_answer, "");

  // Par un agent : le fichier l'emporte sur sa réponse à la même question.
  const r = await tool("submit_proposals", {
    source: { title: "Réponses EuroCRM (mail)", transcript: "Re: suivi\n\n" + text },
    answers: [{ question: "Q-1", answer: "Une semaine.", quote: "Sept jours ouvrés." }],
  });
  assert.equal(r.answers, 2);
  s = await state();
  assert.equal(q(1).proposed_answer, "Sept jours ouvrés.\nPas de relance le week-end.");

  // Analyse par le runner : ses réponses aux questions du fichier sont ignorées, les autres gardées.
  await call("/api/questions/open", { title: "Faut-il un export PDF ?", asked_to: "Client" });
  const pdfRef = (await state()).questions.find((x) => x.title === "Faut-il un export PDF ?").ref;
  const job = await call("/api/sources/upload", { title: "Réponses EuroCRM (2)", text: text + "\nPDF : non, pas d'export PDF.", propose: true });
  assert.equal(job.answers, 2);
  const claim = await runner("claim_next_job", { operation_id: "op", runner: "mac" });
  const done = await runner("report_source_analysis", {
    id: claim.job.id,
    operation_id: "op",
    points: [],
    answers: [
      { question: "Q-1", answer: "Une semaine.", quote: "Sept jours ouvrés." },
      { question: "Q-" + pdfRef, answer: "Non.", quote: "PDF : non, pas d'export PDF." },
    ],
  });
  assert.equal(done.answers, 1);
  s = await state();
  assert.equal(q(1).proposed_answer, "Sept jours ouvrés.\nPas de relance le week-end.");
  assert.equal(q(pdfRef).proposed_answer, "Non.");
});
