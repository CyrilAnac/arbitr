import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/server/index.js";
import { database } from "./sqlite.mjs";

test("runner : réservation, renouvellement, échec, rapport et relance", async (t) => {
  const db = database(":memory:");
  t.after(() => db.close());
  async function call(path, body) {
    const res = await worker.fetch(
      new Request("http://localhost" + path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      }),
      { DB: db },
    );
    const result = await res.json();
    assert.equal(res.status, 200, JSON.stringify(result));
    return result;
  }
  async function tool(name, args = {}, failure = false) {
    const res = await call("/mcp", {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: { project: "demo", ...args } },
    });
    const text = res.result.content[0].text;
    assert.equal(!!res.result.isError, failure, text);
    if (!failure) return JSON.parse(text);
  }
  const state = () => call("/api/state?project=demo");
  const card = (id) => state().then((s) => s.proposals.find((p) => p.id === id));
  const [a, b] = (await state()).proposals.filter((p) => p.status === "pending");

  assert.equal((await tool("claim_next_code_check", { operation_id: "x" })).job, null);
  assert.ok((await state()).projects.find((p) => p.id === "demo").runner_seen);

  await call("/api/checks/request", { project: "demo", id: a.id });
  await call("/api/checks/request", { project: "demo", id: b.id });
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
  await call("/api/checks/request", { project: "demo", id: b.id });
  assert.equal((await card(b.id)).code_error, null);
  const again = await tool("claim_next_code_check", { operation_id: "op5" });
  assert.equal(again.job.id, b.id);
  await call("/api/checks/request", { project: "demo", id: b.id });
  await tool("report_code_check", { ...report, id: b.id, operation_id: "op5" }, true);

  // Une réservation expirée est reprise.
  db.prepare("UPDATE proposals SET code_claim='op6',code_claim_until='2000-01-01T00:00:00Z' WHERE id=?")
    .bind(b.id)
    .run();
  assert.equal((await tool("claim_next_code_check", { operation_id: "op7" })).job.id, b.id);

  // Une vérification demandée sur une carte en attente ne change pas sa décision.
  const pending = await card(b.id);
  await call("/api/review", { ...pending, project: "demo", status: "approved", wiki: true, ticket: false });
  assert.equal((await card(b.id)).check_code, 1);
});
