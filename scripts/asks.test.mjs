import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testEnv } from "./test-env.mjs";
import { startRunner } from "../cli/runner.mjs";

const devis = "Devis V1\nLes remboursements au-delà de 500 € sont validés par le responsable financier.";

// Un document clé, une source, une fiche publiée (WIKI-1) et une question (Q-1).
async function project(t) {
  const env = testEnv(t);
  const { call, tool, state } = env;
  const doc = await tool("submit_proposals", { source: { title: "Devis signé", transcript: devis, key_document: true } });
  const talk = await tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Un remboursement est validé avant paiement." },
    points: [{ title: "Validation des remboursements", body: "Un remboursement est validé avant paiement.", category: "Règle métier", quote: "Un remboursement est validé avant paiement." }],
  });
  const card = (await state()).proposals[0];
  await call("/api/review", { ...card, outcome: "wiki", maturity: "Décidé", scope: "Inclus" });
  const q = await call("/api/questions/open", { title: "Faut-il un justificatif ?", asked_to: "Client" });
  const s = await state();
  return { ...env, doc: doc.source, talk: talk.source, entry: s.entries[0].entry_id, question: q.id };
}
const ask = async (state, id) => (await state()).asks.find((a) => a.id === id);

test("demande à l'IA : réponse recoupée avec le wiki, les questions et les sources", async (t) => {
  const { call, runner, state, job, doc, talk, entry, question } = await project(t);
  await call("/api/asks", { mode: "inconnu", text: "x" }, 400);
  await call("/api/asks", { mode: "answer", text: "  " }, 400);

  const { id } = await call("/api/asks", { mode: "answer", text: "Qui valide un remboursement de 800 € ?" });
  assert.equal(job("ask", id).error, null);
  const claim = await runner("claim_next_job", { operation_id: "a1", runner: "mac" });
  assert.deepEqual([claim.kind, claim.job.mode, claim.job.text], ["ask", "answer", "Qui valide un remboursement de 800 € ?"]);
  // Toutes les sources pour une réponse, documents clés signalés.
  assert.deepEqual(
    claim.sources.map((s) => [s.title, s.key_document]),
    [["Devis signé", true], ["Atelier", false]],
  );
  assert.deepEqual(claim.questions.map((q) => [q.ref, q.status]), [["Q-1", "ouverte"]]);
  assert.deepEqual(claim.choices.stakeholders, ["Client", "Équipe"]);

  const r = await runner("report_ask", {
    id,
    operation_id: "a1",
    result: {
      answer: "Le responsable financier, selon @WIKI-1.",
      wiki: [
        { id: "WIKI-1", note: "Validation avant paiement." },
        { id: entry, note: "Doublon." },
        { id: "WIKI-99", note: "Inventée." },
      ],
      questions: [
        { id: "Q-1", note: "Justificatif." },
        { id: "Q-42", note: "Inventée." },
      ],
      sources: [
        { id: doc, note: "Seuil.", quote: "validés par le responsable financier" },
        { id: talk, note: "Citation inventée.", quote: "Le directeur valide tout." },
        { id: "inconnue", note: "x", quote: "" },
      ],
    },
  });
  assert.deepEqual(r.wiki.map((w) => [w.id, w.title]), [[entry, "Validation des remboursements"]]);
  assert.deepEqual(r.questions.map((q) => [q.id, q.title]), [[question, "Faut-il un justificatif ?"]]);
  assert.deepEqual(r.sources.map((s) => [s.title, !!s.quote]), [["Devis signé", true], ["Atelier", false]]);
  const a = await ask(state, id);
  assert.equal(JSON.parse(a.result).answer, "Le responsable financier, selon @WIKI-1.");
  assert.ok(a.answered_at);
  assert.equal(job("ask", id), null);
  // Déjà rendue : refusée.
  await runner("report_ask", { id, operation_id: "a1", result: { answer: "x" } }, true);
});

test("demande à l'IA : brouillons de question et de fiche, échec et relance", async (t) => {
  const { call, runner, state, job, entry } = await project(t);
  const q = await call("/api/asks", { mode: "question", text: "seuil de validation" });
  let claim = await runner("claim_next_job", { operation_id: "q1" });
  // Rédaction : seuls les documents clés.
  assert.deepEqual(claim.sources.map((s) => s.title), ["Devis signé"]);
  const draft = await runner("report_ask", {
    id: q.id,
    operation_id: "q1",
    result: {
      title: "Quel est le seuil de validation des remboursements ?",
      body: "",
      asked_to: "Inconnu",
      priority: "Inventée",
      entry: "WIKI-1",
      tags: ["Remboursement", "remboursement"],
      note: "Repris du devis.",
    },
  });
  assert.deepEqual([draft.asked_to, draft.priority, draft.entry, draft.tags], ["", "", entry, ["remboursement"]]);

  const f = await call("/api/asks", { mode: "fiche", text: "le paiement passe par Stripe" });
  claim = await runner("claim_next_job", { operation_id: "f1" });
  await runner("report_ask", { id: f.id, operation_id: "f1", result: { title: "Paiement", body: "Stripe.", category: "Inconnue", note: "-" } }, true);
  const fiche = await runner("report_ask", {
    id: f.id,
    operation_id: "f1",
    result: { title: "Paiement par Stripe", body: "Le paiement passe par Stripe.", category: "Décision projet", maturity: "", tags: [], note: "-" },
  });
  assert.deepEqual([fiche.category, fiche.maturity], ["Décision projet", "Réflexion"]);

  // Échec, puis relance : la demande revient dans la file.
  const e = await call("/api/asks", { mode: "answer", text: "Et le délai ?" });
  await call("/api/asks/retry", { id: e.id }, 404);
  await runner("claim_next_job", { operation_id: "e1" });
  await runner("fail_job", { kind: "ask", id: e.id, operation_id: "e1", error: "Agent indisponible." });
  assert.equal(job("ask", e.id).error, "Agent indisponible.");
  await call("/api/asks/retry", { id: e.id });
  assert.equal(job("ask", e.id).error, null);
  assert.equal((await state()).asks.length, 3);
});

test("runner : demande à l'IA préparée avec le wiki, les sources et les questions", async (t) => {
  const { call, tool, runner, state, job, doc, entry } = await project(t);
  // Fiche commentée et vérifiée : écrite avec son fil et son constat.
  await tool("add_comment", { fiche: entry, text: "Vu avec le client." });
  await call("/api/checks/request", { id: (await state()).entries[0].id });
  await runner("claim_next_job", { operation_id: "c1" });
  await runner("report_code_check", { id: (await state()).entries[0].id, operation_id: "c1", status: "Déjà fait", comment: "Validation en place." });
  const bin = mkdtempSync(join(tmpdir(), "arbitr-bin-"));
  writeFileSync(
    join(bin, "claude"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.0 (Claude Code)"); process.exit(0); }
const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
if (!schema.properties.answer) process.exit(3);
const questions = JSON.parse(fs.readFileSync("questions.json", "utf8"));
const wiki = fs.readdirSync("wiki"), sources = fs.readdirSync("sources");
const key = sources.map((f) => fs.readFileSync("sources/" + f, "utf8")).filter((t) => t.includes("document_cle: oui"));
const fiche = fs.readFileSync("wiki/" + wiki[0], "utf8");
if (!fiche.includes("Vu avec le client.") || !fiche.includes("Validation en place.")) process.exit(5);
if (questions[0].ref !== "Q-1" || wiki.length !== 1 || sources.length !== 2 || key.length !== 1) process.exit(4);
const out = { answer: "Le responsable financier.", wiki: [], questions: [], sources: [{ id: ${JSON.stringify(doc)}, note: "Seuil.", quote: "" }] };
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
  const { id } = await call("/api/asks", { mode: "answer", text: "Qui valide ?" });
  let a;
  for (let i = 0; i < 100 && !a?.result && !job("ask", id)?.error; i++) {
    await new Promise((r) => setTimeout(r, 100));
    a = await ask(state, id);
  }
  assert.equal(job("ask", id), null, logs.join("\n"));
  assert.equal(JSON.parse(a.result).sources[0].title, "Devis signé");
  assert.ok(logs.some((l) => l.startsWith("Demande traitée")), logs.join("\n"));
});
