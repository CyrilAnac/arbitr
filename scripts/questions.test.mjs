import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";

test("questions ouvertes : origine, destinataire, modification, sans suite", async (t) => {
  const { call, state } = testEnv(t);
  const open = (q, expected) => call("/api/questions/open", q, expected);
  const { id } = await open({ title: "Qui valide les remboursements ?", body: "Le devis ne le dit pas.", asked_by: "Équipe", asked_to: "Client", priority: "P1" });
  // Valeurs hors paramètres refusées ensemble ; même question déjà ouverte : refusée.
  const bad = await open({ title: "Autre ?", asked_by: "Inconnu", asked_to: "Agent", priority: "P9" }, 400);
  assert.match(bad.error, /origine[\s\S]*destinataire[\s\S]*priorité/);
  await open({ title: "qui valide les remboursements ?" }, 409);
  let [q] = (await state()).questions;
  assert.deepEqual(
    [q.id, q.title, q.body, q.asked_by, q.asked_to, q.priority, q.status, q.rev],
    [id, "Qui valide les remboursements ?", "Le devis ne le dit pas.", "Équipe", "Client", "P1", "open", 1],
  );

  await call("/api/questions/update", { id, rev: 1, asked_to: "Équipe" });
  await call("/api/questions/update", { id, rev: 1, asked_to: "Client" }, 409);
  [q] = (await state()).questions;
  assert.deepEqual([q.asked_to, q.title, q.rev], ["Équipe", "Qui valide les remboursements ?", 2]);

  await call("/api/questions/status", { id, rev: 2, status: "dropped" });
  await call("/api/questions/answer", { id, rev: 3, answer: "Le client." }, 409);
  await call("/api/questions/status", { id, rev: 3, status: "open" });
  assert.equal((await state()).questions[0].status, "open");
});

test("réponse : question close, source créée, cartes proposées par le runner", async (t) => {
  const { call, state, tool, runner } = testEnv(t);
  const { id } = await call("/api/questions/open", { title: "Qui valide les remboursements ?", asked_to: "Client" });
  await call("/api/questions/answer", { id, rev: 1, answer: " " }, 400);
  const r = await call("/api/questions/answer", { id, rev: 1, answer: "Le responsable financier, au-delà de 500 €." });
  await call("/api/questions/answer", { id, rev: 1, answer: "Autre." }, 409);
  let s = await state();
  const q = s.questions[0];
  assert.deepEqual([q.status, q.answer, q.answer_source], ["answered", "Le responsable financier, au-delà de 500 €.", r.source]);
  assert.equal(q.ref, 1);
  assert.equal(s.sources[0].title, "Réponse à Q-1 – Qui valide les remboursements ?");
  const text = (await call("/api/source?id=" + r.source)).transcript;
  assert.equal(
    text,
    "Question Q-1 : Qui valide les remboursements ?\nPosée par : — · Pour : Client\n\nRéponse : Le responsable financier, au-delà de 500 €.",
  );
  assert.equal(s.source_jobs[0].source, r.source);

  // Le runner propose des cartes à partir de la réponse, et peut ouvrir des questions.
  const claim = await runner("claim_next_source_job", { operation_id: "op", runner: "mac" });
  assert.match(claim.job.text, /Réponse : Le responsable financier/);
  assert.ok(claim.question_schema.required.includes("quote"));
  const point = {
    title: "Validation des remboursements",
    body: "Au-delà de 500 €, le responsable financier valide.",
    category: "Règle métier",
    quote: "Le responsable financier, au-delà de 500 €.",
  };
  const question = { question: "Qui valide en dessous de 500 € ?", context: "La réponse ne couvre que le cas au-delà.", asked_to: "Client", priority: "", quote: "" };
  const refused = await runner("report_source_analysis", {
    id: claim.job.id,
    operation_id: "op",
    points: [point],
    questions: [{ ...question, quote: "absent" }],
  });
  assert.match(refused.refused, /extrait absent/);
  assert.equal((await state()).proposals.length, 0);
  const done = await runner("report_source_analysis", { id: claim.job.id, operation_id: "op", points: [point], questions: [question] });
  assert.deepEqual([done.count, done.questions], [1, 1]);
  s = await state();
  assert.deepEqual(s.proposals.map((p) => [p.title, p.source, p.status]), [[point.title, r.source, "pending"]]);
  const asked = s.questions.find((x) => x.status === "open");
  assert.deepEqual([asked.title, asked.asked_by, asked.asked_to, asked.source], [question.question, "Agent", "Client", r.source]);
});

test("agents : open_questions et list_questions", async (t) => {
  const { tool, state, runner } = testEnv(t);
  const tools = (await tool("list_questions")).length;
  assert.equal(tools, 0);
  const q = (question, more = {}) => ({ question, context: "Le devis est muet.", ...more });
  await tool("open_questions", { questions: [q("Délai de relance ?", { asked_to: "Inconnu" })] }, true);
  const r = await tool("open_questions", { questions: [q("Délai de relance ?", { asked_to: "Client" }), q("Délai de relance ?")] });
  assert.deepEqual([r.opened.length, r.duplicates], [1, ["Délai de relance ?"]]);
  assert.deepEqual((await tool("open_questions", { questions: [q("Délai de relance ?")] })).duplicates, ["Délai de relance ?"]);
  const [question] = (await state()).questions;
  assert.equal(question.asked_by, "Agent");
  const listed = await tool("list_questions");
  assert.deepEqual(listed.map((x) => [x.question, x.status, x.asked_to]), [["Délai de relance ?", "ouverte", "Client"]]);
});

test("source déposée : réponses aux questions ouvertes, à confirmer", async (t) => {
  const { call, state, tool, runner } = testEnv(t);
  const a = await call("/api/questions/open", { title: "Qui valide les remboursements ?", asked_to: "Client" });
  const b = await call("/api/questions/open", { title: "Quel délai de relance ?", asked_to: "Client" });
  const c = await call("/api/questions/open", { title: "Faut-il un export PDF ?", asked_to: "Client" });
  const text = "Compte rendu\nLe responsable financier valide les remboursements.\nLa relance part après 7 jours.";
  const up = await call("/api/sources/upload", { title: "Réunion du 3", text, propose: true });
  const claim = await runner("claim_next_source_job", { operation_id: "op", runner: "mac" });
  assert.deepEqual(claim.answer_schema.required, ["question", "answer", "quote"]);
  const report = (answers) => runner("report_source_analysis", { id: claim.job.id, operation_id: "op", points: [], answers });
  const ok = (question, answer, quote) => ({ question, answer, quote });
  // Identifiant inconnu, extrait absent, doublon : refusés ensemble, rien n'est enregistré.
  const refused = await report([
    ok("Q-9", "x", "La relance part après 7 jours."),
    ok("Q-1", "Le responsable financier.", "Le directeur valide."),
    ok("Q-2", "7 jours.", "La relance part après 7 jours."),
    ok("q-2", "7 jours.", "La relance part après 7 jours."),
  ]);
  assert.match(refused.refused, /Réponse 1 : question « Q-9 » inconnue[\s\S]*Réponse 2 : extrait absent[\s\S]*Réponse 4 : question Q-2 déjà donnée/);
  assert.ok((await state()).questions.every((q) => !q.proposed_source));
  // Une question close entre-temps est ignorée.
  await call("/api/questions/status", { id: c.id, rev: 1, status: "dropped" });
  const done = await report([
    ok("Q-1", "Le responsable financier.", "Le responsable financier valide les remboursements."),
    ok("Q-2", "Après 7 jours.", "La relance part après 7 jours."),
    ok("Q-3", "Non.", "Compte rendu"),
  ]);
  assert.equal(done.answers, 2);
  let s = await state();
  const [qa, qb, qc] = [a, b, c].map((x) => s.questions.find((q) => q.id === x.id));
  assert.deepEqual(
    [qa.status, qa.proposed_answer, qa.proposed_quote, qa.proposed_source],
    ["open", "Le responsable financier.", "Le responsable financier valide les remboursements.", up.source],
  );
  assert.equal(qc.proposed_source, null);
  const listed = await tool("list_questions");
  assert.equal(listed.find((x) => x.ref === "Q-2").proposed_answer, "Après 7 jours.");

  // Confirmée : question close avec la source déposée, sans nouvelle analyse.
  await call("/api/questions/proposed", { id: a.id, source: "autre", confirm: true }, 409);
  await call("/api/questions/proposed", { id: a.id, source: up.source, confirm: true });
  await call("/api/questions/proposed", { id: a.id, source: up.source, confirm: true }, 409);
  // Écartée : la question reste ouverte, sans réponse proposée.
  await call("/api/questions/proposed", { id: b.id, source: up.source, confirm: false });
  s = await state();
  const [ca, cb] = [a, b].map((x) => s.questions.find((q) => q.id === x.id));
  assert.deepEqual(
    [ca.status, ca.answer, ca.answer_source, ca.proposed_source, ca.rev],
    ["answered", "Le responsable financier.", up.source, null, qa.rev + 1],
  );
  assert.deepEqual([cb.status, cb.proposed_answer, cb.proposed_source, cb.rev], ["open", "", null, qb.rev]);
  assert.equal(s.source_jobs.length, 1);
});

test("réponse trouvée par un agent : jointe à submit_proposals, même sans carte, confirmée par un humain", async (t) => {
  const { call, state, tool, runner } = testEnv(t);
  const { id } = await call("/api/questions/open", { title: "Qui valide les remboursements ?", asked_to: "Client" });
  const closed = await call("/api/questions/open", { title: "Faut-il un export ?" });
  await call("/api/questions/status", { id: closed.id, rev: 1, status: "dropped" });
  const transcript = "Compte rendu.\nLes remboursements sont validés par le responsable financier.";
  const source = { title: "Compte rendu du 3", transcript };
  // Consignes et schéma : les agents connaissent answers.
  const init = await call("/mcp", { jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.match(init.result.instructions, /answers/);
  assert.match(init.result.instructions, /fiche en réflexion[\s\S]*propose sa révision/);
  // Extrait absent ou question inconnue : rien n'est enregistré.
  await tool(
    "submit_proposals",
    { source, answers: [{ question: "Q-1", answer: "Le responsable financier.", quote: "validés par le directeur" }] },
    true,
  );
  await tool("submit_proposals", { source, answers: [{ question: "Q-9", answer: "Oui.", quote: "Compte rendu." }] }, true);
  assert.equal((await state()).sources.length, 0);
  // Réponse seule, et réponse à une question close : ignorée.
  const r = await tool("submit_proposals", {
    source,
    answers: [
      { question: "q-1", answer: "Le responsable financier.", quote: "validés par le responsable financier" },
      { question: "Q-2", answer: "Non.", quote: "Compte rendu." },
    ],
  });
  assert.deepEqual([r.count, r.answers], [0, 1]);
  const s = await state();
  const q = s.questions.find((x) => x.id === id);
  assert.deepEqual(
    [q.status, q.proposed_answer, q.proposed_quote, q.proposed_source],
    ["open", "Le responsable financier.", "validés par le responsable financier", r.source],
  );
  assert.equal(s.questions.find((x) => x.id === closed.id).proposed_answer, "");
  assert.equal((await tool("list_questions", {})).find((x) => x.id === id).proposed_answer, "Le responsable financier.");
  // Confirmée : la question est close avec cette source.
  await call("/api/questions/proposed", { id, source: r.source, confirm: true });
  const done = (await state()).questions.find((x) => x.id === id);
  assert.deepEqual([done.status, done.answer, done.answer_source], ["answered", "Le responsable financier.", r.source]);
});
