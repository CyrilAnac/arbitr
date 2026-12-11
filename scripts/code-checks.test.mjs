import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/server/index.js";
import { database } from "./sqlite.mjs";

test("vérification indépendante du wiki et des tickets, résultats MCP isolés par carte et projet", async (t) => {
  const db = database(":memory:");
  t.after(() => db.close());
  async function call(path, body, expected = 200) {
    const res = await worker.fetch(
      new Request(
        "http://localhost" + path,
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      ),
      { DB: db },
    );
    const result = await res.json();
    assert.equal(res.status, expected, JSON.stringify(result));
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
  const state = () => call("/api/state?project=demo"),
    queue = () => tool("list_pending_code_checks");
  const before = await state();
  const draft = before.proposals.find((p) => p.status === "pending");
  const review = {
    ...draft,
    project: "demo",
    wiki: false,
    ticket: false,
    check_code: true,
  };
  await call("/api/review", review);
  // Une carte encore à trancher peut être vérifiée avant la décision.
  assert.deepEqual(
    (await queue()).map((c) => c.id),
    [draft.id],
  );
  await call("/api/review", {
    ...review,
    rev: draft.rev + 1,
    status: "approved",
  });
  assert.deepEqual(
    (await queue()).map((c) => c.id),
    [draft.id],
  );
  assert.equal((await state()).entries.length, before.entries.length);
  assert.equal((await state()).tickets.length, before.tickets.length);
  const old = before.entries[0];
  await call("/api/checks/request", { id: old.id, project: "demo" });
  await call("/api/checks/request", { id: old.id, project: "demo" });
  assert.equal((await queue()).length, 2);
  const report = {
    id: old.id,
    status: "Écart",
    comment: "La règle observée diffère : voir src/rules.js.",
  };
  await tool("report_code_check", { ...report, status: "Écartée" }, true);
  await tool("report_code_check", { ...report, comment: "  " }, true);
  const other = await call("/api/projects", { name: "Autre" }, 201);
  await tool("report_code_check", { ...report, project: other.id }, true);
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
  assert.equal(updated.comment, old.comment);
  assert.equal(updated.status, "approved");
  // Relancer efface le constat et remet la carte dans la file.
  await call("/api/checks/request", { id: old.id, project: "demo" });
  assert.equal((await queue()).length, 2);
  assert.equal(
    (await state()).proposals.find((p) => p.id === old.id).code_status,
    null,
  );
  await tool("report_code_check", report);
  const rejected = before.proposals.find((p) => p.status === "rejected");
  await call("/api/checks/request", { id: rejected.id, project: "demo" }, 404);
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
    if (index)
      await call("/api/review", {
        ...item,
        project: "demo",
        wiki: true,
        ticket: true,
        check_code: true,
        status: "approved",
      });
    assert.equal(
      (await tool("report_code_check", { ...report, id: item.id, status }))
        .status,
      status,
    );
  }
  assert.deepEqual(await queue(), []);
});
