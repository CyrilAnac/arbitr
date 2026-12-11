import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";
test("import, validation, wiki, export de tickets et mise à jour concurrente", async (t) => {
  const { db, call, state } = testEnv(t);
  const wiki = () => call("/api/wiki");
  const point = {
    title: "Suivi",
    body: "Le client suit ses demandes.",
    category: "Règle métier",
    quote: "suivre ses demandes",
  };
  const batch = {
    source: {
      title: "Réunion",
      transcript: "Le client veut suivre ses demandes.",
    },
    points: [point],
  };
  await call(
    "/api/import",
    { ...batch, points: [point, { ...point, quote: "citation absente" }] },
    400,
  );
  assert.equal((await state()).sources.length, 0);
  await call("/api/import", batch);
  assert.equal((await call("/api/import", batch)).duplicate, true);
  assert.equal((await wiki()).length, 0);
  const review = (x, status, more = {}, code = 200) =>
    call(
      "/api/review",
      { ...x, status, wiki: true, ticket: true, ...more },
      code,
    );
  let [x] = (await state()).proposals;
  await review(x, "pending", { comment: "À vérifier" });
  await review(x, "approved", {}, 409);
  [x] = (await state()).proposals;
  await review(x, "approved");
  await review(x, "approved", {}, 409);
  let [entry] = await wiki();
  assert.equal(entry.comment, "À vérifier");
  assert.equal(entry.source.quote, point.quote);
  const mcp = async (name, args, failed = false) => {
    const r = await call("/mcp", {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name, arguments: args },
    });
    assert.equal(!!r.result.isError, failed, r.result.content[0].text);
    if (!failed) return JSON.parse(r.result.content[0].text);
  };
  const ready = async () => (await mcp("list_ready_tickets", {})).tickets;
  // Sans destination, l'export n'est pas possible.
  await mcp("list_ready_tickets", {}, true);
  await mcp("claim_ticket_export", { id: x.id, operation_id: "op-0" }, true);
  await mcp("set_ticket_destination", { tool: "Outil test", target: "PM" });
  assert.deepEqual((await state()).ticketDestination, { tool: "Outil test", target: "PM" });
  assert.deepEqual((await mcp("list_ready_tickets", {})).destination, { tool: "Outil test", target: "PM" });
  const [ticket] = await ready();
  assert.equal(ticket.id, x.id);
  assert.equal(ticket.comment, "À vérifier");
  assert.equal(ticket.quote, point.quote);
  const claim = { id: ticket.id, operation_id: "op-a" };
  const reserved = await mcp("claim_ticket_export", claim);
  assert.equal(reserved.marker, "Arbitr:" + ticket.id);
  await mcp("claim_ticket_export", claim);
  await mcp("claim_ticket_export", { ...claim, operation_id: "op-b" }, true);
  assert.deepEqual(await ready(), []);
  const receipt = {
    ...claim,
    tool: "Outil test",
    reference: "PM-42",
    url: "https://example.org/PM-42",
  };
  await mcp(
    "confirm_ticket_export",
    { ...receipt, operation_id: "op-b" },
    true,
  );
  await mcp("confirm_ticket_export", receipt);
  await mcp("confirm_ticket_export", receipt);
  await mcp("confirm_ticket_export", { ...receipt, reference: "PM-43" }, true);
  await mcp("claim_ticket_export", claim, true);
  assert.equal((await state()).tickets[0].external_ref, "PM-42");
  [entry] = await wiki();
  for (const title of ["Suivi client", "Suivi alternatif"]) {
    await call("/api/import", {
      ...batch,
      points: [{ ...point, title, target: entry.id, base_rev: entry.revision }],
    });
  }
  const pending = (await state()).proposals.filter(
    (x) => x.status === "pending",
  );
  await review(pending[0], "approved", { ticket: false });
  await review(pending[1], "approved", {}, 409);
  assert.equal((await wiki()).length, 1);
  assert.equal((await wiki())[0].title, pending[0].title);
  assert.equal((await state()).tickets.length, 1);
  assert.equal((await state()).tickets[0].title, point.title);
  assert.deepEqual(await ready(), []);
  await review(pending[1], "rejected");
  const tools = await call("/mcp", {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "read_wiki", arguments: {} },
  });
  assert.equal(
    JSON.parse(tools.result.content[0].text)[0].title,
    pending[0].title,
  );
  await call("/api/import", {
    ...batch,
    points: [{ ...point, title: "Seulement un ticket" }],
  });
  const ticketOnly = (await state()).proposals.find(
    (x) => x.title === "Seulement un ticket",
  );
  await review(ticketOnly, "approved", { wiki: false });
  assert.equal((await wiki()).length, 1);
  await mcp("claim_ticket_export", { id: ticketOnly.id, operation_id: "lost" });
  db.prepare("UPDATE ticket_exports SET expires=? WHERE id=?")
    .bind("2000-01-01", ticketOnly.id)
    .run();
  assert.equal((await ready())[0].id, ticketOnly.id);
  await mcp("claim_ticket_export", {
    id: ticketOnly.id,
    operation_id: "retry",
  });
  await mcp(
    "confirm_ticket_export",
    { ...receipt, id: ticketOnly.id, operation_id: "lost" },
    true,
  );
});
