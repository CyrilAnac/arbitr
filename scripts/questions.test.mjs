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
  const { call, state, tool } = testEnv(t);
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
  const claim = await tool("claim_next_source_job", { operation_id: "op", runner: "mac" });
  assert.match(claim.job.text, /Réponse : Le responsable financier/);
  assert.ok(claim.question_schema.required.includes("quote"));
  const point = {
    title: "Validation des remboursements",
    body: "Au-delà de 500 €, le responsable financier valide.",
    category: "Règle métier",
    quote: "Le responsable financier, au-delà de 500 €.",
  };
  const question = { question: "Qui valide en dessous de 500 € ?", context: "La réponse ne couvre que le cas au-delà.", asked_to: "Client", priority: "", quote: "" };
  const refused = await tool("report_source_analysis", {
    id: claim.job.id,
    operation_id: "op",
    points: [point],
    questions: [{ ...question, quote: "absent" }],
  });
  assert.match(refused.refused, /extrait absent/);
  assert.equal((await state()).proposals.length, 0);
  const done = await tool("report_source_analysis", { id: claim.job.id, operation_id: "op", points: [point], questions: [question] });
  assert.deepEqual([done.count, done.questions], [1, 1]);
  s = await state();
  assert.deepEqual(s.proposals.map((p) => [p.title, p.source, p.status]), [[point.title, r.source, "pending"]]);
  const asked = s.questions.find((x) => x.status === "open");
  assert.deepEqual([asked.title, asked.asked_by, asked.asked_to, asked.source], [question.question, "Agent", "Client", r.source]);
});

test("agents : open_questions et list_questions", async (t) => {
  const { tool, state } = testEnv(t);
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
