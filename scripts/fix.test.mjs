import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startRunner } from "../cli/runner.mjs";
import { testEnv } from "./test-env.mjs";

// Vérification du code faite par le runner sur une carte.
async function checked(env, id, status = "Écart", comment = "Le code relance après 10 jours, pas 7.") {
  await env.call("/api/checks/request", { id });
  const claim = await env.runner("claim_next_job", { operation_id: "check-" + id });
  assert.equal(claim.job.id, id);
  await env.tool("report_code_check", { id, operation_id: "check-" + id, status, comment });
}

test("correction proposée : après une analyse, sur une carte à trancher ou une fiche en vigueur", async (t) => {
  const env = testEnv(t);
  const { call, state, seed, runner, job } = env;
  await seed(["approved", "pending", "rejected"]);
  const s = await state();
  const card = (n) => s.proposals.find((c) => c.title === "Carte " + n);

  // Sans analyse, ou carte écartée : refusée.
  await call("/api/ai/fix", { id: card(1).id, request: "" }, 409);
  await call("/api/ai/fix", { id: card(2).id, request: "" }, 409);
  await checked(env, card(1).id);
  await call("/api/ai/fix", { id: card(1).id, request: "x".repeat(2001) }, 400);
  await call("/api/ai/fix", { id: card(1).id, request: 3 }, 400);
  await call("/api/ai/fix", { id: card(1).id, request: "  L'implémentation a raison.  " });
  const claim = await runner("claim_next_job", { operation_id: "fix-1" });
  assert.equal(claim.kind, "fix");
  assert.deepEqual(
    [claim.job.id, claim.job.request, claim.job.code_status, claim.job.code_comment, claim.job.ai_review, claim.job.ref],
    [card(1).id, "L'implémentation a raison.", "Écart", "Le code relance après 10 jours, pas 7.", null, null],
  );
  // Sans réservation : refusé ; titre ou contenu manquant : refusé.
  const fix = { title: "Relance à 10 jours", body: "Une relance part après 10 jours.", note: "Aligné sur le code." };
  await runner("report_fix", { id: card(1).id, operation_id: "autre", fix }, true);
  await runner("report_fix", { id: card(1).id, operation_id: "fix-1", fix: { ...fix, body: " " } }, true);
  await runner("report_fix", { id: card(1).id, operation_id: "fix-1", fix });
  let x = (await state()).proposals.find((p) => p.id === card(1).id);
  assert.deepEqual(JSON.parse(x.fix), fix);
  assert.ok(x.fix_at);
  assert.equal(x.fix_request, "L'implémentation a raison.");
  assert.equal(job("fix", card(1).id), null);
  // Rien n'est changé dans la carte : l'humain reprend la correction.
  assert.equal(x.body, "Contenu 1.");

  // Écartée : la carte n'en garde rien.
  await call("/api/ai/fix/dismiss", { id: card(1).id });
  x = (await state()).proposals.find((p) => p.id === card(1).id);
  assert.deepEqual([x.fix, x.fix_at, x.fix_request], [null, null, null]);

  // Fiche en vigueur : sa version courante ; une fois archivée, plus de correction.
  const fiche = s.entries.find((e) => e.id === card(0).id);
  await checked(env, card(0).id, "Partiellement", "Seule la moitié est faite.");
  await call("/api/ai/fix", { id: card(0).id, request: "" });
  const next = await runner("claim_next_job", { operation_id: "fix-2" });
  assert.deepEqual([next.kind, next.job.ref, next.job.request], ["fix", fiche.ref, ""]);
  await runner("fail_job", { kind: "fix", id: card(0).id, operation_id: "fix-2", error: "Agent indisponible." });
  assert.equal(job("fix", card(0).id).error, "Agent indisponible.");
  await call("/api/wiki/archive", { entry: fiche.entry_id, base_rev: fiche.entry_rev, archived: true });
  await call("/api/ai/fix", { id: card(0).id, request: "" }, 409);
  // Demande devenue sans objet : retirée par le runner.
  assert.equal((await runner("claim_next_job", { operation_id: "fix-3" })).job, null);
});

test("runner : correction préparée avec les analyses et la demande, dans le dépôt", async (t) => {
  const env = testEnv(t);
  const { call, state, seed, runner, job } = env;
  await seed(["pending"]);
  const [card] = (await state()).proposals;
  await checked(env, card.id);
  const repo = realpathSync(mkdtempSync(join(tmpdir(), "arbitr-repo-")));
  const bin = mkdtempSync(join(tmpdir(), "arbitr-bin-"));
  writeFileSync(
    join(bin, "claude"),
    `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.0 (Claude Code)"); process.exit(0); }
const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
if (!schema.properties.note || process.cwd() !== ${JSON.stringify(repo)}) process.exit(3);
const prompt = args[1];
if (!prompt.includes("« L'implémentation a raison. »") || !prompt.includes("Constat : Le code relance après 10 jours, pas 7.")) process.exit(4);
console.log(JSON.stringify({ structured_output: { title: "Relance", body: "Après 10 jours.", note: "Aligné sur le code." } }));
`,
    { mode: 0o755 },
  );
  const path = process.env.PATH;
  process.env.PATH = bin + ":" + path;
  const logs = [];
  const stop = startRunner({ tool: (name, args) => runner(name, args), repo, name: "mac", log: (...x) => logs.push(x.join(" ")) });
  t.after(() => {
    stop();
    process.env.PATH = path;
  });
  await call("/api/ai/fix", { id: card.id, request: "L'implémentation a raison." });
  let x;
  for (let i = 0; i < 100 && !x?.fix && !job("fix", card.id)?.error; i++) {
    await new Promise((r) => setTimeout(r, 100));
    x = (await state()).proposals.find((p) => p.id === card.id);
  }
  assert.equal(job("fix", card.id), null, logs.join("\n"));
  assert.deepEqual(JSON.parse(x.fix), { title: "Relance", body: "Après 10 jours.", note: "Aligné sur le code." });
  assert.ok(logs.some((l) => l.startsWith("Correction proposée")), logs.join("\n"));
});
