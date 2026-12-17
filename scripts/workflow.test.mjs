import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";
test("import, validation, wiki, export de tickets et mise à jour concurrente", async (t) => {
  const { db, call, state, elapse } = testEnv(t);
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
  const review = (x, status, { ticket, ...more } = {}, code = 200) =>
    call(
      "/api/review",
      { ...x, outcome: ticket ? "ticket" : status === "approved" ? "wiki" : status, ...more },
      code,
    );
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
  let [x] = (await state()).proposals;
  await review(x, "pending", { add_comment: "À vérifier" });
  await review(x, "approved", {}, 409);
  [x] = (await state()).proposals;
  // Wiki + ticket : une destination, et une fiche « Décidé ».
  await review(x, "approved", { ticket: true, maturity: "Décidé", scope: "Inclus" }, 409);
  await mcp("list_ready_tickets", {}, true);
  await mcp("set_ticket_destination", { tool: "Outil test", target: "PM" });
  assert.deepEqual((await state()).ticketDestination, { tool: "Outil test", target: "PM" });
  await review(x, "approved", { ticket: true }, 409);
  await review(x, "approved", { ticket: true, maturity: "Décidé", scope: "Inclus" });
  await review(x, "approved", {}, 409);
  let [entry] = await wiki();
  assert.deepEqual(
    entry.comments.map((c) => [c.author, c.text, c.revision]),
    [["Cyril", "À vérifier", 1]],
  );
  assert.equal(entry.source.quote, point.quote);
  assert.deepEqual((await mcp("list_ready_tickets", {})).destination, { tool: "Outil test", target: "PM" });
  // Le ticket attend le délai d'annulation de la décision.
  assert.deepEqual(await ready(), []);
  elapse();
  const [ticket] = await ready();
  assert.equal(ticket.entry_id, entry.id);
  assert.equal(ticket.comments, "Cyril : À vérifier");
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
  assert.equal(JSON.parse((await state()).entries[0].external_ticket).ref, "PM-42");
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
  // La fiche a déjà son ticket : une mise à jour n'en demande pas d'autre.
  await review(pending[0], "approved", { ticket: true, maturity: "Décidé", scope: "Inclus" }, 409);
  await review(pending[0], "approved");
  await review(pending[1], "approved", {}, 409);
  assert.equal((await wiki()).length, 1);
  assert.equal((await wiki())[0].title, pending[0].title);
  // Le ticket créé garde la version envoyée.
  assert.deepEqual(
    (await state()).tickets.map((x) => [x.title, x.status, x.entry_id]),
    [[point.title, "exported", entry.id]],
  );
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
  // Réservation perdue : reprise après expiration ; l'ancienne est refusée.
  await call("/api/import", {
    ...batch,
    points: [{ ...point, title: "Seulement un ticket" }],
  });
  const ticketOnly = (await state()).proposals.find(
    (x) => x.title === "Seulement un ticket",
  );
  await review(ticketOnly, "approved", { ticket: true, maturity: "Décidé", scope: "Inclus" });
  assert.equal((await wiki()).length, 2);
  const open = (await state()).tickets.find((t) => t.title === "Seulement un ticket");
  elapse();
  assert.equal((await ready())[0].id, open.id);
  await mcp("claim_ticket_export", { id: open.id, operation_id: "lost" });
  assert.deepEqual(await ready(), []);
  db.run("UPDATE jobs SET claim_until=? WHERE kind='ticket' AND target=?", "2000-01-01", open.id);
  assert.equal((await ready())[0].id, open.id);
  await mcp("claim_ticket_export", {
    id: open.id,
    operation_id: "retry",
  });
  await mcp(
    "confirm_ticket_export",
    { ...receipt, id: open.id, operation_id: "lost" },
    true,
  );
});

test("submit_proposals : refus tout ou rien, chaque point fautif nommé", async (t) => {
  const { call, state, seed } = testEnv(t);
  await seed(["approved"]);
  const [entry] = (await state()).entries;
  const submit = async (points) => {
    const res = await call("/mcp", {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "submit_proposals",
        arguments: { source: { title: "Revue", transcript: "Point A\nPoint B\nPoint C" }, points },
      },
    });
    return { error: !!res.result.isError, text: res.result.content[0].text };
  };
  const point = (title, quote, extra = {}) => ({ title, body: "Contenu.", category: "Règle métier", quote, ...extra });
  const before = (await state()).proposals.length;

  const r = await submit([
    point("Nouvelle règle", "Point A"),
    point("Chemin de code", "Point B", { target: "src/domain/demandes.js", base_rev: 1 }),
    point("Révision périmée", "Point C", { target: entry.entry_id, base_rev: 7 }),
    point("Sans révision", "Point C", { target: entry.entry_id }),
    point("Citation inventée", "Point Z"),
    point("Révision orpheline", "Point A", { base_rev: 1 }),
  ]);
  assert.ok(r.error);
  assert.match(r.text, /^5 points refusés, aucun point enregistré/);
  assert.match(r.text, /Point 2 « Chemin de code » : target « src\/domain\/demandes\.js » n'est l'id d'aucune fiche/);
  assert.match(r.text, /Point 3 « Révision périmée » : la fiche « Carte 0 » a été modifiée depuis la révision 7 ; révision actuelle : 1/);
  assert.match(r.text, /Point 4 « Sans révision » : base_rev manquant/);
  assert.match(r.text, /Point 5 « Citation inventée » : extrait absent/);
  assert.match(r.text, /Point 6 « Révision orpheline » : base_rev sans target/);
  assert.doesNotMatch(r.text, /Point 1/);
  assert.equal((await state()).proposals.length, before);

  // Seul conflit : 409, pour relire la fiche et proposer à nouveau.
  const res = await call("/api/import", {
    source: { title: "Revue", transcript: "Point C" },
    points: [point("Révision périmée", "Point C", { target: entry.entry_id, base_rev: 2 })],
  }, 409);
  assert.match(res.error, /^Point refusé, aucun point enregistré :\n- Point 1 « Révision périmée » : la fiche/);

  const ok = await submit([point("Nouvelle règle", "Point A"), point("Révision", "Point C", { target: entry.entry_id, base_rev: 1 })]);
  assert.ok(!ok.error, ok.text);
  assert.equal((await state()).proposals.length, before + 2);
});
