import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";

test("vérification du code et commentaire IA gardés par la fiche, datés, signalés quand le contenu change", async (t) => {
  const { call, tool, state, seed } = testEnv(t);
  await seed(["approved"]);
  let [e] = (await state()).entries;
  await call("/api/checks/request", { id: e.id });
  await tool("report_code_check", { id: e.id, status: "Déjà fait", comment: "Voir src/a.js:3." });
  const check = async () => {
    [e] = (await state()).entries;
    return [e.code_status, e.code_comment, e.code_rev];
  };
  // Tags, priorité, maturité : le constat reste.
  await call("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes: { tags: ["export"], maturity: "Implémenté", scope: "Inclus" } });
  assert.deepEqual(await check(), ["Déjà fait", "Voir src/a.js:3.", null]);
  // Archivée puis restaurée : même contenu, même constat.
  await call("/api/wiki/archive", { entry: e.entry_id, base_rev: e.entry_rev, archived: true });
  [e] = (await state()).entries;
  await call("/api/wiki/archive", { entry: e.entry_id, base_rev: e.entry_rev, archived: false });
  assert.deepEqual(await check(), ["Déjà fait", "Voir src/a.js:3.", null]);
  assert.equal((await tool("read_wiki", {}))[0].code_check.status, "Déjà fait");
  // Contenu changé : le constat reste, rattaché à la révision vérifiée.
  const checked = e.entry_rev;
  await call("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes: { body: "Autre règle." } });
  assert.deepEqual(await check(), ["Déjà fait", "Voir src/a.js:3.", checked]);
  assert.equal((await tool("read_wiki", {}))[0].code_check.revision, checked);
  // Une révision suivante garde la révision vérifiée.
  await call("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes: { title: "Autre titre" } });
  assert.deepEqual(await check(), ["Déjà fait", "Voir src/a.js:3.", checked]);
  assert.deepEqual(await tool("list_pending_code_checks"), []);
  // Relancée : l'ancien constat reste jusqu'au nouveau, qui porte sur la version courante.
  await call("/api/checks/request", { id: e.id });
  assert.deepEqual(await check(), ["Déjà fait", "Voir src/a.js:3.", checked]);
  await tool("report_code_check", { id: e.id, status: "Écart", comment: "Nouveau constat." });
  assert.deepEqual(await check(), ["Écart", "Nouveau constat.", null]);
  assert.equal((await tool("read_wiki", {}))[0].code_check.revision, undefined);
});

test("fiche décidée ou archivée : ses questions ouvertes choisies sont classées sans suite", async (t) => {
  const { call, state, seed } = testEnv(t);
  await seed(["pending", "pending"]);
  const cards = (await state()).proposals;
  for (const c of cards) await call("/api/review", { ...c, outcome: "wiki", maturity: "Réflexion" });
  const fiche = (title) => state().then((s) => s.entries.find((e) => e.title === title));
  let a = await fiche("Carte 0"),
    b = await fiche("Carte 1");
  const ask = async (title, entry) => (await call("/api/questions/open", { title, entry })).id;
  const q1 = await ask("Quel délai ?", a.entry_id),
    q2 = await ask("Quel canal ?", a.entry_id),
    q3 = await ask("Qui valide ?", b.entry_id),
    other = await ask("Sans fiche ?");
  const status = async () => Object.fromEntries((await state()).questions.map((q) => [q.id, q.status]));
  // Décidée : seules les questions choisies, et seulement celles de la fiche.
  await call("/api/wiki/update", { entry: a.entry_id, base_rev: a.entry_rev, changes: { maturity: "Décidé", scope: "Inclus" }, drop_questions: [q1, q3, other] });
  assert.deepEqual(await status(), { [q1]: "dropped", [q2]: "open", [q3]: "open", [other]: "open" });
  // Révision refusée (conflit) : aucune question n'est touchée.
  await call("/api/wiki/archive", { entry: b.entry_id, base_rev: b.entry_rev + 1, archived: true, drop_questions: [q3] }, 409);
  assert.equal((await status())[q3], "open");
  await call("/api/wiki/archive", { entry: b.entry_id, base_rev: b.entry_rev, archived: true, drop_questions: [q3] });
  assert.equal((await status())[q3], "dropped");
  await call("/api/wiki/update", { entry: a.entry_id, base_rev: (await fiche("Carte 0")).entry_rev, changes: { tags: ["x"] }, drop_questions: "q" }, 400);
  // Une fiche archivée ne reçoit plus de question ; une question déjà liée se modifie encore.
  b = await fiche("Carte 1");
  await call("/api/questions/open", { title: "Encore ?", entry: b.entry_id }, 400);
  const q = (await state()).questions.find((x) => x.id === q3);
  await call("/api/questions/status", { id: q3, rev: q.rev, status: "open" });
  await call("/api/questions/update", { id: q3, rev: q.rev + 1, entry: b.entry_id, body: "Toujours ouverte." });
});

test("sources pour les agents : liste, filtre et lecture par tranches", async (t) => {
  const { call, tool } = testEnv(t);
  const long = ("Devis.\n" + "Lot 1 : portail. ".repeat(9000)).trim();
  await tool("submit_proposals", { source: { title: "Devis signé", transcript: long, key_document: true } });
  await tool("submit_proposals", {
    source: { title: "Atelier du 3", transcript: "Une relance part après 7 jours." },
    points: [{ title: "Relance", body: "Après 7 jours.", category: "Règle métier", quote: "Une relance part après 7 jours." }],
  });
  const all = await tool("list_sources", {});
  assert.deepEqual(all.map((s) => [s.title, s.key_document, s.cards, s.pending]), [["Atelier du 3", false, 1, 1], ["Devis signé", true, 0, 0]]);
  assert.equal(all[1].length, long.length);
  assert.deepEqual((await tool("list_sources", { key_document: true })).map((s) => s.title), ["Devis signé"]);
  assert.deepEqual((await tool("list_sources", { query: "atelier" })).map((s) => s.title), ["Atelier du 3"]);
  // Lecture par tranches jusqu'au bout.
  let text = "",
    offset = 0;
  for (;;) {
    const r = await tool("read_source", { source: all[1].id, offset, length: 50000 });
    text += r.text;
    if (r.next_offset === undefined) break;
    offset = r.next_offset;
  }
  assert.equal(text, long);
  await tool("read_source", { source: "inconnue" }, true);
  await tool("read_source", { source: all[1].id, length: 200000 }, true);
  // Un agent retrouve la source d'une fiche par read_wiki.
  const tools = await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.ok(["list_sources", "read_source"].every((n) => tools.result.tools.some((x) => x.name === n)));
});

test("MCP : les agents n'ont que les outils métier ; les travaux du runner passent hors MCP", async (t) => {
  const { call, tool, runner } = testEnv(t);
  const tools = (await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).result.tools.map((x) => x.name);
  assert.deepEqual(tools.sort(), [
    "add_comment",
    "claim_ticket_export",
    "confirm_ticket_export",
    "list_pending_code_checks",
    "list_questions",
    "list_ready_tickets",
    "list_sources",
    "open_questions",
    "party_document",
    "read_source",
    "read_wiki",
    "report_arbitr_feedback",
    "report_code_check",
    "set_key_document",
    "set_source_sharing",
    "set_ticket_destination",
    "submit_proposals",
  ]);
  for (const name of ["claim_next_job", "renew_job", "fail_job", "report_runner_agent", "report_ai_review"])
    assert.match(
      (await call("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: {} } })).result.content[0].text,
      /Outil inconnu/,
    );
  // Le runner garde ses appels, et les outils des agents dont il a besoin.
  assert.deepEqual(await runner("claim_next_job", { operation_id: "op", runner: "mac" }), { job: null });
  assert.ok(Array.isArray(await runner("read_wiki", {})));
  await runner("appel_inconnu", {}, true);
  await tool("read_wiki", {});
});
