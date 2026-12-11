import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";

test("runner : réservation, renouvellement, échec, rapport et relance", async (t) => {
  const { db, call, tool, state, seed } = testEnv(t);
  await seed(["pending", "pending"]);
  const card = (id) => state().then((s) => s.proposals.find((p) => p.id === id));
  const [a, b] = (await state()).proposals.filter((p) => p.status === "pending");

  assert.equal((await tool("claim_next_code_check", { operation_id: "x" })).job, null);
  assert.ok((await state()).project.runner_seen);

  await call("/api/checks/request", { id: a.id });
  await call("/api/checks/request", { id: b.id });
  const first = await tool("claim_next_code_check", { operation_id: "op1", runner: "mac" });
  assert.equal(first.job.id, a.id);
  assert.equal(first.job.quote, a.quote);
  // La carte réservée n'est pas reprise par un second runner.
  const second = await tool("claim_next_code_check", { operation_id: "op2" });
  assert.equal(second.job.id, b.id);
  assert.equal((await tool("claim_next_code_check", { operation_id: "op3" })).job, null);

  await tool("renew_code_check", { id: a.id, operation_id: "op1" });
  await tool("renew_code_check", { id: a.id, operation_id: "op2" }, true);
  // Un rapport sans réservation ne remplace pas le travail du runner.
  const report = { id: a.id, status: "Déjà fait", comment: "Voir src/a.js." };
  await tool("report_code_check", report, true);
  await tool("report_code_check", { ...report, operation_id: "op2" }, true);
  await tool("report_code_check", { ...report, operation_id: "op1" });
  const done = await card(a.id);
  assert.equal(done.code_status, "Déjà fait");
  assert.equal(done.code_claim, null);

  await tool("fail_code_check", { id: b.id, operation_id: "op2", error: "Dépôt introuvable." });
  assert.equal((await card(b.id)).code_error, "Dépôt introuvable.");
  assert.equal((await tool("claim_next_code_check", { operation_id: "op4" })).job, null);

  // Relancer remet la carte en file et invalide l'ancienne réservation.
  await call("/api/checks/request", { id: b.id });
  assert.equal((await card(b.id)).code_error, null);
  const again = await tool("claim_next_code_check", { operation_id: "op5" });
  assert.equal(again.job.id, b.id);
  await call("/api/checks/request", { id: b.id });
  await tool("report_code_check", { ...report, id: b.id, operation_id: "op5" }, true);

  // Une réservation expirée est reprise.
  db.prepare("UPDATE proposals SET code_claim='op6',code_claim_until='2000-01-01T00:00:00Z' WHERE id=?")
    .bind(b.id)
    .run();
  assert.equal((await tool("claim_next_code_check", { operation_id: "op7" })).job.id, b.id);

  // Une vérification demandée sur une carte en attente ne change pas sa décision.
  const pending = await card(b.id);
  await call("/api/review", { ...pending, status: "approved", wiki: true, ticket: false });
  assert.equal((await card(b.id)).check_code, 1);
});

test("runner : disponibilité de l'agent", async (t) => {
  const { tool, state } = testEnv(t);
  await tool("report_runner_agent", { runner: "mac" }, true);
  await tool("report_runner_agent", { runner: "mac", error: "Commande « claude » introuvable sur cette machine." });
  let project = (await state()).project;
  assert.ok(project.runner_seen);
  assert.equal(project.runner_name, "mac");
  assert.equal(project.runner_agent, null);
  assert.equal(project.runner_agent_error, "Commande « claude » introuvable sur cette machine.");
  await tool("report_runner_agent", { runner: "mac", agent: "claude 2.1.0 (Claude Code)", error: "" });
  project = (await state()).project;
  assert.equal(project.runner_agent, "claude 2.1.0 (Claude Code)");
  assert.equal(project.runner_agent_error, null);
});

test("runner : test de la commande de l'agent", async (t) => {
  const { checkAgent } = await import("../cli/runner.mjs");
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const bin = mkdtempSync(join(tmpdir(), "arbitr-bin-"));
  const path = process.env.PATH;
  t.after(() => {
    process.env.PATH = path;
    rmSync(bin, { recursive: true, force: true });
  });
  assert.match((await checkAgent("autre", bin)).error, /Agent inconnu/);

  process.env.PATH = bin;
  assert.equal((await checkAgent("claude", bin)).error, "Commande « claude » introuvable sur cette machine.");

  const claude = join(bin, "claude");
  writeFileSync(claude, "#!/bin/sh\necho '2.1.0 (Claude Code)'\n", { mode: 0o755 });
  assert.deepEqual(await checkAgent("claude", bin), { agent: "claude 2.1.0 (Claude Code)" });

  writeFileSync(claude, "#!/bin/sh\necho 'boom' >&2\nexit 3\n", { mode: 0o755 });
  assert.equal((await checkAgent("claude", bin)).error, "« claude --version » a échoué : boom");
});
