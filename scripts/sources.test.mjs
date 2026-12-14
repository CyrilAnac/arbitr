import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testEnv } from "./test-env.mjs";
import { linkTools, startRunner } from "../cli/runner.mjs";

const pdf = Buffer.from("%PDF-1.4\n% faux PDF de test\n").toString("base64");
const devis = "Devis V1\nL'export CSV des factures est inclus.\nLa signature électronique n'est pas prévue.";

test("sources déposées : texte, analyse par le runner, contrôles des cartes", async (t) => {
  const { call, tool, state, runner, job: runJob } = testEnv(t);
  // Sans analyse : la source est enregistrée, sans travail.
  const plain = await call("/api/sources/upload", { title: "Notes", text: "Simple note.", propose: false });
  assert.equal(plain.job, null);
  await call("/api/sources/upload", { title: "Notes", kind: "Inconnue", text: "x", propose: true }, 400);

  const up = await call("/api/sources/upload", {
    title: "Devis",
    text: devis,
    key_document: true,
    propose: true,
    file_name: "devis.docx",
  });
  let s = await state();
  assert.deepEqual(
    s.sources.map((x) => [x.title, x.key_document]),
    [["Devis", 1], ["Notes", 0]],
  );
  const job = s.source_jobs.find((j) => j.id === up.job);
  assert.equal(job.source, up.source);
  assert.equal(job.file_name, "devis.docx");
  await call("/api/sources/analyze", { source: up.source }, 409);

  const claim = await runner("claim_next_job", { operation_id: "op1", runner: "mac" });
  assert.equal(claim.job.text, devis);
  assert.equal(claim.job.pdf, undefined);
  assert.match(claim.rules, /citation exacte et contiguë/);
  assert.deepEqual(claim.point_schema.properties.stakeholders.items.enum, ["Client", "Équipe"]);
  assert.equal((await runner("claim_next_job", { operation_id: "op2", runner: "mac" })).job, null);
  await call("/api/sources/remove", { id: up.job }, 409);

  // Citation absente : refus rendu au runner, rien n'est enregistré.
  const point = { title: "Export CSV", body: "Export CSV des factures.", category: "Règle métier", scope: "Inclus" };
  const refused = await runner("report_source_analysis", {
    id: up.job,
    operation_id: "op1",
    points: [{ ...point, quote: "L'export Excel est inclus." }],
  });
  assert.match(refused.refused, /extrait absent de la transcription/);
  assert.equal((await state()).proposals.length, 0);
  await runner("report_source_analysis", { id: up.job, operation_id: "autre", points: [] }, true);
  const done = await runner("report_source_analysis", {
    id: up.job,
    operation_id: "op1",
    points: [{ ...point, quote: "L'export CSV des factures est inclus." }],
  });
  assert.deepEqual(done, { source: up.source, count: 1, questions: 0, answers: 0 });
  s = await state();
  assert.deepEqual(
    s.proposals.map((x) => [x.title, x.source, x.status, x.scope]),
    [["Export CSV", up.source, "pending", "Inclus"]],
  );
  assert.equal(s.source_jobs.find((j) => j.id === up.job).count, 1);
  assert.ok(s.source_jobs.find((j) => j.id === up.job).done_at);

  // Nouvelle analyse d'une source existante, en échec, relancée puis retirée.
  const again = await call("/api/sources/analyze", { source: up.source });
  await call("/api/sources/retry", { id: again.job }, 409);
  await runner("claim_next_job", { operation_id: "op3", runner: "mac" });
  await runner("renew_job", { kind: "source", id: again.job, operation_id: "op3", runner: "mac" });
  await runner("fail_job", { kind: "source", id: again.job, operation_id: "op3", error: "Agent indisponible." });
  assert.equal(runJob("source", again.job).error, "Agent indisponible.");
  await call("/api/sources/retry", { id: again.job });
  assert.equal(runJob("source", again.job).error, null);
  await call("/api/sources/remove", { id: again.job });
  assert.equal((await state()).source_jobs.some((j) => j.id === again.job), false);
});

test("sources déposées : PDF transcrit par le runner", async (t) => {
  const { call, tool, state, db, runner, job: runJob } = testEnv(t);
  await call("/api/sources/upload", { title: "Faux", pdf: "bm9uIHBkZg==", propose: true }, 400);
  const up = await call("/api/sources/upload", { title: "Cahier des charges", pdf, propose: false, key_document: true });
  assert.equal(up.source, null);
  const claim = await runner("claim_next_job", { operation_id: "op1", runner: "mac" });
  assert.equal(claim.job.pdf, pdf);
  assert.equal(claim.job.text, undefined);
  await runner("report_source_analysis", { id: up.job, operation_id: "op1", points: [] }, true);
  const saved = await runner("report_source_text", { id: up.job, operation_id: "op1", text: devis });
  assert.equal(saved.done, true);
  const s = await state();
  const job = s.source_jobs.find((j) => j.id === up.job);
  assert.equal(job.source, saved.source);
  assert.ok(job.done_at);
  assert.deepEqual(
    s.sources.map((x) => [x.title, x.key_document]),
    [["Cahier des charges", 1]],
  );
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM source_job_parts")).n, 0);
  assert.equal((await call("/api/source?id=" + saved.source)).transcript, devis);
});

test("runner : transcription d'un PDF puis cartes proposées, refus corrigé", async (t) => {
  const { call, tool, state, runner, job: runJob } = testEnv(t);
  // Faux claude : transcrit, puis propose une citation inexacte, puis la bonne.
  const bin = mkdtempSync(join(tmpdir(), "arbitr-bin-"));
  writeFileSync(
    join(bin, "claude"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.0 (Claude Code)"); process.exit(0); }
const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
let out;
if (schema.properties.text) {
  if (!fs.existsSync("document.pdf")) process.exit(2);
  out = { text: ${JSON.stringify(devis)}, last_page: 1, done: true };
} else {
  const first = !fs.existsSync("essai");
  fs.writeFileSync("essai", "1");
  const quote = first ? "L'export Excel est inclus." : fs.readFileSync("source.txt", "utf8").split("\\n")[1];
  if (!first && !args[1].includes("Un premier envoi a été refusé")) process.exit(3);
  out = { points: [{ title: "Export CSV", body: "Export CSV des factures.", category: "Règle métier", quote }] };
}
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
  const up = await call("/api/sources/upload", { title: "Devis", pdf, propose: true });
  let job;
  for (let i = 0; i < 100 && !job?.done_at && !runJob("source", up.job)?.error; i++) {
    await new Promise((r) => setTimeout(r, 100));
    job = (await state()).source_jobs.find((j) => j.id === up.job);
  }
  assert.equal(runJob("source", up.job), null, logs.join("\n"));
  assert.equal(job.count, 1);
  const s = await state();
  assert.deepEqual(
    s.proposals.map((x) => [x.title, x.quote, x.source]),
    [["Export CSV", "L'export CSV des factures est inclus.", job.source]],
  );
  assert.ok(logs.some((l) => l.startsWith("Transcrit : Devis")));
});

test("sources déposées : lien seul lu par le runner, lien d'origine d'un texte", async (t) => {
  const { call, tool, state, runner, job: runJob } = testEnv(t);
  await call("/api/sources/upload", { url: "notion.so/page", propose: true }, 400);
  // Avec un texte, le lien est celui de la source originale.
  const withText = await call("/api/sources/upload", { title: "CR", text: "Compte rendu.", url: "https://www.notion.so/cr-1", propose: false });
  assert.equal((await call("/api/source?id=" + withText.source)).url, "https://www.notion.so/cr-1");
  // Lien seul, sans titre : le titre vient de la page.
  const up = await call("/api/sources/upload", { url: "https://www.notion.so/atelier-2", propose: false });
  assert.equal(up.source, null);
  const claim = await runner("claim_next_job", { operation_id: "op1", runner: "mac" });
  assert.deepEqual([claim.job.file_type, claim.job.url, claim.job.title, claim.job.pdf, claim.job.text], ["link", "https://www.notion.so/atelier-2", "", undefined, undefined]);
  await runner("report_source_text", { id: up.job, operation_id: "op1", text: devis }, true);
  const saved = await runner("report_source_text", { id: up.job, operation_id: "op1", text: devis, title: "Atelier du 12" });
  const s = await state();
  assert.deepEqual(
    [s.sources.find((x) => x.id === saved.source).title, s.sources.find((x) => x.id === saved.source).url],
    ["Atelier du 12", "https://www.notion.so/atelier-2"],
  );
  assert.equal(s.source_jobs.find((j) => j.id === up.job).title, "Atelier du 12");
});

test("runner : outils de lecture d'un lien, limités à son site", () => {
  assert.deepEqual(linkTools("https://www.notion.so/x-1"), [
    "mcp__claude_ai_Notion__notion-fetch",
    "mcp__notion__notion-fetch",
    "mcp__Notion__notion-fetch",
  ]);
  assert.ok(linkTools("https://team.notion.site/x").includes("mcp__claude_ai_Notion__notion-fetch"));
  assert.ok(linkTools("https://docs.google.com/document/d/1/edit").includes("mcp__claude_ai_Google_Docs__read_doc"));
  assert.deepEqual(linkTools("https://wiki.example.com/cr"), ["WebFetch(domain:wiki.example.com)"]);
  assert.deepEqual(linkTools("https://evilnotion.so/x"), ["WebFetch(domain:evilnotion.so)"]);
});

test("runner : page lue puis cartes proposées", async (t) => {
  const { call, tool, state, runner, job: runJob } = testEnv(t);
  // Faux claude : vérifie les outils permis pour la page, puis propose une carte.
  const bin = mkdtempSync(join(tmpdir(), "arbitr-bin-"));
  writeFileSync(
    join(bin, "claude"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.0 (Claude Code)"); process.exit(0); }
const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
const list = (flag) => args.slice(args.indexOf(flag) + 1, args.findIndex((a, i) => i > args.indexOf(flag) && a.startsWith("--")));
let out;
if (schema.properties.status) {
  const allow = list("--allowedTools"), deny = list("--disallowedTools");
  if (allow.join() !== "WebFetch(domain:wiki.example.com)" || deny.includes("WebFetch") || !deny.includes("Bash")) process.exit(4);
  out = { status: "ok", title: "Atelier facturation", text: ${JSON.stringify(devis)}, comment: "" };
} else {
  if (list("--disallowedTools").indexOf("WebFetch") < 0) process.exit(5);
  const quote = fs.readFileSync("source.txt", "utf8").split("\\n")[1];
  out = { points: [{ title: "Export CSV", body: "Export CSV des factures.", category: "Règle métier", quote }] };
}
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
  const up = await call("/api/sources/upload", { url: "https://wiki.example.com/cr", propose: true });
  let job;
  for (let i = 0; i < 100 && !job?.done_at && !runJob("source", up.job)?.error; i++) {
    await new Promise((r) => setTimeout(r, 100));
    job = (await state()).source_jobs.find((j) => j.id === up.job);
  }
  assert.equal(runJob("source", up.job), null, logs.join("\n"));
  assert.deepEqual([job.title, job.count], ["Atelier facturation", 1]);
  const s = await state();
  assert.deepEqual(s.sources.map((x) => [x.title, x.url]), [["Atelier facturation", "https://wiki.example.com/cr"]]);
  assert.ok(logs.some((l) => l === "Page lue : Atelier facturation"));
});
