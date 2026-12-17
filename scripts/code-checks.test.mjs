import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";

test("vérification indépendante du wiki et des tickets, résultats MCP isolés par carte", async (t) => {
  const { call, tool, state, seed } = testEnv(t);
  await seed(["approved", "approved", "pending", "pending", "pending", "rejected"]);
  const queue = () => tool("list_pending_code_checks");
  const before = await state();
  const draft = before.proposals.find((p) => p.status === "pending");
  // Une carte encore à trancher peut être vérifiée avant la décision.
  await call("/api/checks/request", { id: draft.id });
  assert.deepEqual(
    (await queue()).map((c) => c.id),
    [draft.id],
  );
  // La vérification reste demandée une fois la carte publiée.
  await call("/api/review", { ...draft, maturity: "Décidé", scope: "Inclus", outcome: "wiki" });
  assert.deepEqual(
    (await queue()).map((c) => c.id),
    [draft.id],
  );
  assert.equal((await state()).entries.length, before.entries.length + 1);
  assert.equal((await state()).tickets.length, before.tickets.length);
  const old = before.entries[0];
  await call("/api/checks/request", { id: old.id });
  await call("/api/checks/request", { id: old.id });
  assert.equal((await queue()).length, 2);
  const report = {
    id: old.id,
    status: "Écart",
    comment: "La règle observée diffère : voir src/rules.js.",
  };
  await tool("report_code_check", { ...report, status: "Écartée" }, true);
  await tool("report_code_check", { ...report, comment: "  " }, true);
  await tool("report_code_check", { ...report, id: "inconnue" }, true);
  await tool("report_code_check", report);
  await tool("report_code_check", report);
  await tool("report_code_check", { ...report, status: "Déjà fait" }, true);
  assert.equal((await queue()).length, 1);
  const wiki = await tool("read_wiki");
  assert.equal(
    wiki.find((e) => e.id === old.entry_id).code_check.comment,
    report.comment,
  );
  const updated = (await state()).proposals.find((p) => p.id === old.id);
  assert.equal(updated.code_status, "Écart");
  assert.equal(updated.status, "approved");
  // Relancer remet la carte dans la file ; le constat reste jusqu'au nouveau.
  await call("/api/checks/request", { id: old.id });
  assert.equal((await queue()).length, 2);
  assert.equal(
    (await state()).proposals.find((p) => p.id === old.id).code_status,
    "Écart",
  );
  await tool("report_code_check", report);
  const rejected = before.proposals.find((p) => p.status === "rejected");
  await call("/api/checks/request", { id: rejected.id }, 404);
  await tool("report_code_check", { ...report, id: rejected.id }, true);
  for (const [index, status] of [
    "Déjà fait",
    "Pas implémenté",
    "Partiellement",
  ].entries()) {
    const item =
      index === 0
        ? draft
        : before.proposals.filter(
            (p) => p.status === "pending" && p.id !== draft.id,
          )[index - 1];
    if (index) {
      await call("/api/checks/request", { id: item.id });
      await call("/api/review", { ...item, outcome: "wiki" });
    }
    assert.equal(
      (await tool("report_code_check", { ...report, id: item.id, status }))
        .status,
      status,
    );
  }
  assert.deepEqual(await queue(), []);
});
