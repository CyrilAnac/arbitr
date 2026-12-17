import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { parse, syncWiki } from "../cli/wiki-files.mjs";
import { testEnv } from "./test-env.mjs";

test("décision annulée : carte écartée, nouvelle fiche, mise à jour ; la carte revient à trancher", async (t) => {
  const { db, call, state, seed } = testEnv(t);
  const s = await seed(["approved", "pending", "pending", "pending"]);
  const card = (n, from = s) => from.proposals.find((c) => c.title === "Carte " + n && !c.target);
  const undo = (x, expected) => call("/api/review/undo", { id: x.id }, expected);

  // Écartée : de nouveau à trancher ; pas encore tranchée : refusée.
  await call("/api/review", { ...card(1), outcome: "rejected" });
  await undo(card(1), 200);
  let now = await state();
  assert.equal(card(1, now).status, "pending");
  assert.equal(card(1, now).decided_at, null);
  await undo(card(1), 409);
  await call("/api/review/undo", { id: "inconnue" }, 404);

  // Nouvelle fiche, avec un commentaire écrit en tranchant : retirée du wiki,
  // le fil revient à la carte.
  await call("/api/comments", { proposal: card(2).id, body: "À voir." });
  await call("/api/review", { ...card(2), outcome: "wiki", maturity: "Décidé", scope: "Inclus", body: "Décidée.", add_comment: "Validée." });
  now = await state();
  const fiche = now.entries.find((e) => e.id === card(2).id);
  assert.ok(fiche.ref);
  await call("/api/comments", { entry: fiche.entry_id, body: "Sur la fiche." });
  await undo(card(2), 200);
  now = await state();
  assert.equal(card(2, now).status, "pending");
  // Ce qui a été décidé reste sur la carte.
  assert.equal(card(2, now).body, "Décidée.");
  assert.equal(card(2, now).maturity, "Décidé");
  assert.ok(!now.entries.some((e) => e.id === card(2).id));
  assert.ok(!now.revisions.some((r) => r.entry === fiche.entry_id));
  assert.ok(!(await call("/api/wiki")).some((e) => e.title === "Carte 2"));
  assert.deepEqual(
    now.comments.filter((c) => c.proposal === card(2).id).map((c) => [c.body, c.entry]),
    [
      ["À voir.", null],
      ["Validée.", null],
      ["Sur la fiche.", null],
    ],
  );
  // Tranchée de nouveau avant l'effacement de la fiche retirée : elle est reprise, même numéro.
  await call("/api/review", { ...card(2, now), outcome: "wiki" });
  now = await state();
  const again = now.entries.find((e) => e.id === card(2).id);
  assert.deepEqual([again.entry_id, again.ref, again.published], [fiche.entry_id, fiche.ref, 1]);
  assert.equal(now.comments.filter((c) => c.entry === fiche.entry_id).length, 3);

  // Mise à jour d'une fiche : la version précédente redevient courante, en révision suivante.
  const entry = s.entries[0];
  await call("/api/import", {
    source: { title: "Suite", transcript: "Point 0 revu" },
    points: [{ title: "Carte 0", body: "Revue.", category: "Règle métier", quote: "Point 0 revu", target: entry.entry_id, base_rev: entry.entry_rev }],
  });
  const update = (await state()).proposals.find((c) => c.target);
  await call("/api/review", { ...update, outcome: "wiki", maturity: "Décidé", scope: "Inclus", add_comment: "Mise à jour validée." });
  await undo(update, 200);
  now = await state();
  const restored = now.entries.find((e) => e.entry_id === entry.entry_id);
  assert.equal(restored.body, "Contenu 0.");
  assert.equal(restored.entry_rev, entry.entry_rev + 2);
  assert.equal(now.revisions.find((r) => r.entry === entry.entry_id && r.rev === restored.entry_rev).origin, "undo");
  const back = now.proposals.find((c) => c.id === update.id);
  assert.deepEqual([back.status, back.base_rev], ["pending", restored.entry_rev]);
  assert.deepEqual(
    now.comments.filter((c) => c.proposal === update.id).map((c) => [c.body, c.entry]),
    [["Mise à jour validée.", null]],
  );
  // Tranchée de nouveau sur la version rétablie.
  await call("/api/review", { ...back, outcome: "wiki" });
  assert.equal((await state()).entries.find((e) => e.entry_id === entry.entry_id).body, "Revue.");

  // Refus : fiche changée depuis (archivée), question posée sur la fiche.
  const archived = (await state()).entries.find((e) => e.entry_id === entry.entry_id);
  await call("/api/wiki/archive", { entry: archived.entry_id, base_rev: archived.entry_rev, archived: true });
  await undo(back, 409);
  await call("/api/review", { ...card(3), outcome: "wiki", maturity: "Réflexion" });
  const asked = (await state()).entries.find((e) => e.id === card(3).id);
  await call("/api/questions/open", { title: "Qui décide ?", entry: asked.entry_id });
  const refused = await call("/api/review/undo", { id: card(3).id }, 409);
  assert.match(refused.error, /question/);
  assert.equal(db.get("SELECT status FROM proposals WHERE id=?", card(3).id).status, "approved");
});

test("décision annulée : ticket retenu pendant le délai d'annulation, puis plus annulable", async (t) => {
  const { call, tool, state, seed, runner, job, elapse } = testEnv(t);
  await seed(["pending", "pending"]);
  await tool("set_ticket_destination", { tool: "GitHub Issues", target: "acme/app" });
  const [a, b] = (await state()).proposals;
  await call("/api/review", { ...a, outcome: "ticket", maturity: "Décidé", scope: "Inclus" });
  const ticket = (await state()).tickets[0];
  // Ni le runner ni un agent ne le prennent avant le délai.
  assert.equal((await runner("claim_next_job", { operation_id: "op1" })).job, null);
  assert.deepEqual((await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_ready_tickets", arguments: {} } })).result.content[0].text.includes(ticket.id), false);
  await call("/api/review/undo", { id: a.id });
  let now = await state();
  assert.deepEqual(now.tickets, []);
  assert.equal(job("ticket", ticket.id), null);
  assert.equal(now.proposals.find((p) => p.id === a.id).status, "pending");

  // Délai écoulé, ticket réservé : la décision reste.
  await call("/api/review", { ...b, outcome: "ticket", maturity: "Décidé", scope: "Inclus" });
  elapse();
  const claimed = await runner("claim_next_job", { operation_id: "op2" });
  assert.equal(claimed.kind, "ticket");
  const refused = await call("/api/review/undo", { id: b.id }, 409);
  assert.match(refused.error, /ticket/);
});

test("décision annulée : fichier de la fiche effacé, puis la fiche ; mise à jour rétablie dans le fichier", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "essai" }));
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const post = async (path, body, expected = 200) => {
    const res = await p.call(path, body);
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
  };
  const state = async () => (await p.call("/api/state")).json();
  const sync = () => syncWiki(p, (...m) => console.log("[sync]", ...m));
  const dir = join(root, "docs/arbitr");
  await p.tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Seul le responsable clôture. Un dossier se rouvre." },
    points: [
      { title: "Clôture", body: "Seul le responsable clôture.", category: "Règle métier", quote: "Seul le responsable clôture." },
      { title: "Réouverture", body: "Un dossier se rouvre.", category: "Règle métier", quote: "Un dossier se rouvre." },
    ],
  });
  const first = await state();
  const [cloture, reouverture] = ["Clôture", "Réouverture"].map((title) => first.proposals.find((c) => c.title === title));
  await post("/api/review", { ...cloture, outcome: "wiki", maturity: "Décidé", scope: "Inclus", add_comment: "Validé." });
  await post("/api/review", { ...reouverture, outcome: "wiki", maturity: "Décidé", scope: "Inclus" });
  await sync();
  assert.ok(existsSync(join(dir, "cloture.md")));
  const ref = (await state()).entries.find((e) => e.title === "Clôture").ref;

  await post("/api/review/undo", { id: cloture.id });
  await sync();
  assert.ok(!existsSync(join(dir, "cloture.md")));
  assert.doesNotMatch(readFileSync(join(dir, "README.md"), "utf8"), /Clôture/);
  // Fiche effacée : le fil reste sur la carte, le numéro est libéré.
  assert.equal(p.db.get("SELECT COUNT(*) AS n FROM entries WHERE proposal=?", cloture.id).n, 0);
  let now = await state();
  assert.deepEqual(now.comments.filter((c) => c.proposal === cloture.id).map((c) => [c.body, c.entry]), [["Validé.", null]]);
  assert.equal(await sync(), 0);
  // Tranchée de nouveau : une fiche, le fil une seule fois.
  await post("/api/review", { ...now.proposals.find((c) => c.title === "Clôture"), outcome: "wiki" });
  await sync();
  now = await state();
  assert.ok(now.entries.find((e) => e.title === "Clôture").ref > ref);
  assert.deepEqual(parse(readFileSync(join(dir, "cloture.md"), "utf8")).comments.map((c) => c.body), ["Validé."]);

  // Mise à jour annulée : le fichier revient à la version précédente, sans le fil de la carte.
  const fiche = now.entries.find((e) => e.title === "Réouverture");
  await p.tool("submit_proposals", {
    source: { title: "Suite", transcript: "Un dossier se rouvre sous 30 jours." },
    points: [
      { title: "Réouverture", body: "Sous 30 jours.", category: "Règle métier", quote: "Un dossier se rouvre sous 30 jours.", target: fiche.entry_id, base_rev: fiche.entry_rev },
    ],
  });
  const update = (await state()).proposals.find((c) => c.target === fiche.entry_id && c.status === "pending");
  await post("/api/review", { ...update, outcome: "wiki", maturity: "Décidé", scope: "Inclus", add_comment: "Trente jours." });
  await sync();
  assert.match(readFileSync(join(dir, "reouverture.md"), "utf8"), /Sous 30 jours\.[\s\S]*Trente jours\./);
  await post("/api/review/undo", { id: update.id });
  await sync();
  const file = parse(readFileSync(join(dir, "reouverture.md"), "utf8"));
  assert.equal(file.body, "Un dossier se rouvre.");
  assert.deepEqual(file.comments, []);
  now = await state();
  assert.deepEqual(now.comments.filter((c) => c.proposal === update.id).map((c) => [c.body, c.entry]), [["Trente jours.", null]]);
  assert.equal(now.proposals.find((c) => c.id === update.id).status, "pending");
  assert.equal(await sync(), 0);
});
