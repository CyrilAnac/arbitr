import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testEnv } from "./test-env.mjs";
import { startRunner } from "../cli/runner.mjs";

const devis = "Devis V1\nLes remboursements au-delà de 500 € sont validés par le responsable financier.";

// Un projet avec un document clé, une fiche publiée, une question répondue et
// une question ouverte.
async function project(t) {
  const env = testEnv(t);
  const { call, tool, state } = env;
  const doc = await tool("submit_proposals", { source: { title: "Devis signé", transcript: devis, key_document: true } });
  await tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Un remboursement est validé avant paiement." },
    points: [{ title: "Validation des remboursements", body: "Un remboursement est validé avant paiement.", category: "Règle métier", quote: "Un remboursement est validé avant paiement." }],
  });
  const card = (await state()).proposals[0];
  await call("/api/review", { ...card, outcome: "wiki" });
  const done = await call("/api/questions/open", { title: "Faut-il un justificatif ?", asked_to: "Client" });
  await call("/api/questions/answer", { id: done.id, rev: 1, answer: "Oui, toujours." });
  const { id } = await call("/api/questions/open", { title: "Qui valide un remboursement de 800 € ?", asked_to: "Client" });
  const s = await state();
  return { ...env, doc: doc.source, entry: s.entries[0].entry_id, id };
}

test("hypothèse IA : demande, réservation, recoupement, sans hypothèse, échec", async (t) => {
  const { call, tool, runner, state, job, doc, entry, id } = await project(t);
  const question = async () => (await state()).questions.find((q) => q.id === id);

  await call("/api/questions/hypothesis", { id });
  const claim = await runner("claim_next_job", { operation_id: "h1", runner: "mac" });
  assert.deepEqual([claim.kind, claim.job.id], ["hypothesis", id]);
  assert.deepEqual(claim.key_documents.map((d) => [d.title, d.text]), [["Devis signé", devis]]);
  assert.deepEqual(claim.answered.map((q) => [q.question, q.answer]), [["Faut-il un justificatif ?", "Oui, toujours."]]);
  // Reste l'analyse de la réponse déjà donnée, pas d'autre hypothèse.
  assert.equal((await runner("claim_next_job", { operation_id: "h2" })).kind, "source");

  // Fiche inconnue et citation absente du document : retirées.
  const h = await runner("report_question_hypothesis", {
    id,
    operation_id: "h1",
    hypothesis: {
      level: "Fondée",
      answer: "Le responsable financier.",
      reasoning: "Le devis le prévoit au-delà de 500 €.",
      wiki: [
        { id: entry, note: "Validation avant paiement." },
        { id: "inventee", note: "Fiche inexistante." },
      ],
      documents: [
        { id: doc, note: "Seuil de 500 €.", quote: "Les remboursements au-delà de 500 € sont validés par le responsable financier." },
        { id: doc, note: "Citation inventée.", quote: "Le directeur valide tout." },
      ],
    },
  });
  assert.deepEqual(h.wiki.map((w) => [w.title, w.note]), [["Validation des remboursements", "Validation avant paiement."]]);
  assert.deepEqual(h.documents.map((d) => !!d.quote), [true, false]);
  let q = await question();
  assert.equal(JSON.parse(q.ai_hypothesis).answer, "Le responsable financier.");
  assert.equal(job("hypothesis", id), null);

  // Sans hypothèse : pas de réponse proposée, même si l'agent en écrit une.
  await call("/api/questions/hypothesis", { id });
  await runner("claim_next_job", { operation_id: "h3" });
  const none = await runner("report_question_hypothesis", {
    id,
    operation_id: "h3",
    hypothesis: { level: "Sans hypothèse", answer: "Peut-être le client.", reasoning: "Rien dans le projet.", wiki: [], documents: [] },
  });
  assert.equal(none.answer, "");
  await runner("report_question_hypothesis", { id, operation_id: "h3", hypothesis: { level: "Fondée", answer: "x", reasoning: "x" } }, true);

  // Échec, puis texte de la question modifié : l'hypothèse ne vaut plus.
  await call("/api/questions/hypothesis", { id });
  await runner("claim_next_job", { operation_id: "h4" });
  await runner("fail_job", { kind: "hypothesis", id, operation_id: "h4", error: "Agent indisponible." });
  q = await question();
  assert.equal(job("hypothesis", id).error, "Agent indisponible.");
  await call("/api/questions/update", { id, rev: q.rev, asked_to: "Équipe" });
  assert.equal(job("hypothesis", id).error, "Agent indisponible.");
  q = await question();
  await call("/api/questions/update", { id, rev: q.rev, title: "Qui valide un remboursement de 900 € ?" });
  q = await question();
  assert.deepEqual([job("hypothesis", id), q.ai_hypothesis], [null, null]);

  // Question répondue : plus d'hypothèse.
  await call("/api/questions/answer", { id, rev: q.rev, answer: "Le responsable financier." });
  await call("/api/questions/hypothesis", { id }, 404);
});

test("runner : hypothèse IA préparée avec le wiki, les documents clés et les réponses", async (t) => {
  const { call, tool, runner, state, job, doc, id } = await project(t);
  const bin = mkdtempSync(join(tmpdir(), "arbitr-bin-"));
  writeFileSync(
    join(bin, "claude"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.0 (Claude Code)"); process.exit(0); }
const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
if (!schema.properties.level) process.exit(3);
const answered = JSON.parse(fs.readFileSync("questions.json", "utf8"));
const wiki = fs.readdirSync("wiki"), docs = fs.readdirSync("documents");
if (answered[0].answer !== "Oui, toujours." || wiki.length !== 1 || docs.length !== 1) process.exit(4);
const out = {
  level: "Fondée",
  answer: "Le responsable financier.",
  reasoning: "Le devis le prévoit.",
  wiki: [],
  documents: [{ id: ${JSON.stringify(doc)}, note: "Seuil.", quote: "validés par le responsable financier" }],
};
console.log(JSON.stringify({ structured_output: out }));
`,
    { mode: 0o755 },
  );
  const path = process.env.PATH;
  process.env.PATH = bin + ":" + path;
  const logs = [];
  const stop = startRunner({ tool: (name, args) => runner(name, args), repo: bin, name: "mac", log: (...x) => logs.push(x.join(" ")) });
  t.after(() => {
    stop();
    process.env.PATH = path;
  });
  await call("/api/questions/hypothesis", { id });
  let q;
  for (let i = 0; i < 100 && !q?.ai_hypothesis && !job("hypothesis", id)?.error; i++) {
    await new Promise((r) => setTimeout(r, 100));
    q = (await state()).questions.find((x) => x.id === id);
  }
  assert.equal(job("hypothesis", id), null, logs.join("\n"));
  const h = JSON.parse(q.ai_hypothesis);
  assert.deepEqual([h.level, h.answer, h.documents[0].quote], ["Fondée", "Le responsable financier.", "validés par le responsable financier"]);
  assert.ok(logs.some((l) => l.startsWith("Hypothèse IA (Fondée)")), logs.join("\n"));
});
