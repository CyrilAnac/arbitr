import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testEnv } from "./test-env.mjs";
import { database } from "./sqlite.mjs";
import { render, parse } from "../cli/wiki-files.mjs";

const point = (title, quote, extra = {}) => ({ title, body: title + ".", category: "Règle métier", quote, ...extra });

test("propriétés d'une carte : valeurs des paramètres, livraison seulement si incluse", async (t) => {
  const { call, state, env } = testEnv(t);
  const transcript = "Export CSV. Relance. Archivage.";
  const bad = await call(
    "/api/import",
    {
      source: { title: "Atelier", transcript, kind: "Podcast" },
      points: [
        point("Export", "Export CSV.", { priority: "P9", stakeholders: ["Inconnu"], maturity: "Peut-être" }),
      ],
    },
    400,
  );
  assert.match(bad.error, /catégorie de source : « Podcast »/);

  const r = await call("/api/import", {
    source: { title: "Atelier", transcript, kind: "Réunion" },
    points: [
      point("Export", "Export CSV.", { priority: "P9", stakeholders: ["Inconnu"], maturity: "Peut-être" }),
      point("Relance", "Relance.", { scope: "Non inclus", delivery: "V2" }),
    ],
  }, 400);
  assert.match(r.error, /Point 1 « Export » : .*priorité : « P9 » \(attendu : vide, « P1 », « P2 », « P3 »\)/);
  assert.match(r.error, /maturité : « Peut-être »/);
  assert.match(r.error, /partie prenante : « Inconnu » \(attendu : « Client », « Équipe »\)/);

  await call("/api/import", {
    source: { title: "Atelier", transcript, kind: "Réunion" },
    points: [
      point("Export", "Export CSV.", {
        priority: "P1",
        stakeholders: ["Client", "Client", "Équipe"],
        maturity: "Décidé",
        scope: "Inclus",
        delivery: "V2",
      }),
      point("Relance", "Relance.", { scope: "Non inclus", delivery: "V2" }),
    ],
  });
  const s = await state();
  assert.equal(s.sources[0].kind, "Réunion");
  const [exp, rel] = ["Export", "Relance"].map((title) => s.proposals.find((x) => x.title === title));
  assert.deepEqual(
    [exp.priority, JSON.parse(exp.stakeholders), exp.maturity, exp.scope, exp.delivery],
    ["P1", ["Client", "Équipe"], "Décidé", "Inclus", "V2"],
  );
  // Hors périmètre, la livraison n'a pas de sens.
  assert.equal(rel.delivery, "À définir");
  assert.equal(rel.maturity, "Réflexion");

  // Une valeur retirée des paramètres reste acceptée sur la carte qui la porte.
  env.SETTINGS.set({ priorities: ["Haute", "Basse"], stakeholders: ["Client"] });
  await call("/api/review", { ...exp, status: "pending", wiki: true, ticket: false });
  await call("/api/review", { ...rel, status: "pending", priority: "P1", wiki: true, ticket: false }, 400);

  // Le schéma MCP propose les valeurs des paramètres.
  const tools = await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
  const submit = tools.result.tools.find((x) => x.name === "submit_proposals").inputSchema;
  assert.deepEqual(submit.properties.points.items.properties.priority.enum, ["", "Haute", "Basse"]);
  assert.deepEqual(submit.properties.points.items.properties.stakeholders.items.enum, ["Client"]);
  assert.deepEqual(submit.properties.points.items.properties.delivery.enum, ["À définir", "V1", "V2", "V3"]);
});

test("sortie d'une carte : wiki, wiki + ticket ou écartée ; un ticket part d'une fiche « Décidé »", async (t) => {
  const { call, state, seed } = testEnv(t);
  await seed(["pending", "pending", "pending"]);
  const cards = (await state()).proposals;
  const card = (i) => cards.find((c) => c.title === "Carte " + i);
  await call("/api/review", { ...card(0), status: "approved", wiki: true, ticket: false });
  // Un ticket part toujours d'une fiche du wiki, décidée, vers une destination.
  const refused = await call("/api/review", { ...card(1), status: "approved", wiki: false, ticket: true }, 400);
  assert.match(refused.error, /fiche du wiki/);
  const wikiTicket = (more, expected) =>
    call("/api/review", { ...card(1), status: "approved", wiki: true, ticket: true, ...more }, expected);
  assert.match((await wikiTicket({ maturity: "Décidé" }, 409)).error, /Destination des tickets/);
  await call("/api/tickets/destination", { tool: "GitHub Issues", target: "acme/app" });
  assert.match((await wikiTicket({}, 409)).error, /« Décidé »/);
  await wikiTicket({ maturity: "Décidé" });
  await call("/api/review", { ...card(2), status: "rejected", wiki: false, ticket: false });
  let s = await state();
  assert.ok(s.proposals.every((p) => p.decided_at));
  assert.equal(s.entries.length, 2);
  const fiche = s.entries.find((e) => e.title === "Carte 1");
  assert.deepEqual(
    s.tickets.map((x) => [x.title, x.entry_id, x.entry_rev, !!x.export_requested]),
    [["Carte 1", fiche.entry_id, 1, true]],
  );
  assert.equal(s.revisions.length, 2);

  // Depuis une fiche : une demande à la fois, seulement « Décidé ».
  await call("/api/tickets/create", { entry: fiche.entry_id }, 409);
  const other = s.entries.find((e) => e.title === "Carte 0");
  assert.match((await call("/api/tickets/create", { entry: other.entry_id }, 409)).error, /« Décidé »/);
  await call("/api/wiki/update", { entry: other.entry_id, base_rev: 1, changes: { maturity: "Décidé" } });
  await call("/api/tickets/create", { entry: other.entry_id });
  s = await state();
  assert.equal(s.tickets.length, 2);
  await call("/api/tickets/remove", { id: s.tickets.find((x) => x.entry_id === other.entry_id).id });
  s = await state();
  assert.equal(s.tickets.length, 1);
  assert.equal(s.entries.length, 2);

  // Tant qu'il n'est pas créé, le ticket suit sa fiche.
  const ticket = s.tickets[0];
  await call("/api/wiki/update", { entry: fiche.entry_id, base_rev: 1, changes: { title: "Carte 1 précisée" } });
  await call("/api/wiki/update", { entry: fiche.entry_id, base_rev: 1, changes: { title: "Autre" } }, 409);
  s = await state();
  assert.deepEqual([s.tickets[0].id, s.tickets[0].title, s.tickets[0].entry_rev], [ticket.id, "Carte 1 précisée", 2]);
  // Sans changement, pas de nouvelle révision.
  assert.deepEqual(await call("/api/wiki/update", { entry: fiche.entry_id, base_rev: 2, changes: { title: "Carte 1 précisée" } }), {
    entry: fiche.entry_id,
    rev: 2,
  });

  // Ticket créé à la main : la fiche garde son lien, et n'en demande plus d'autre.
  const link = (entry, more, expected) =>
    call("/api/tickets/link", { entry, tool: "Linear", reference: "ENG-7", ...more }, expected);
  await link(other.entry_id, { url: "javascript:alert(1)" }, 400);
  await link(other.entry_id, { url: "https://linear.app/acme/issue/ENG-7" });
  await link(other.entry_id, {}, 409);
  await call("/api/tickets/create", { entry: other.entry_id }, 409);
  // Le lien remplace une demande pas encore traitée.
  await link(fiche.entry_id, { reference: "ENG-8" });
  s = await state();
  assert.deepEqual(
    s.entries.map((e) => [e.title, JSON.parse(e.external_ticket).ref]).sort(),
    [["Carte 0", "ENG-7"], ["Carte 1 précisée", "ENG-8"]],
  );
  assert.deepEqual(s.tickets.map((x) => x.status), ["exported", "exported"]);
});

test("fiche déplacée dans une vue : nouvelle révision, la mise à jour en attente suit", async (t) => {
  const { call, state, seed } = testEnv(t);
  await seed(["pending"]);
  const card = (await state()).proposals[0];
  await call("/api/review", {
    ...card,
    scope: "Inclus",
    delivery: "V2",
    status: "approved",
    wiki: true,
    ticket: false,
  });
  let entry = (await state()).entries[0];
  // Mise à jour de la fiche proposée par un agent, en attente.
  await call("/api/import", {
    source: { title: "Suite", transcript: "Point 0 revu." },
    points: [point("Carte 0 revue", "Point 0 revu.", { target: entry.entry_id, base_rev: entry.entry_rev })],
  });

  const move = (base_rev, changes, expected) => call("/api/wiki/update", { entry: entry.entry_id, base_rev, changes }, expected);
  await move(entry.entry_rev, { maturity: "Peut-être" }, 400);
  await move(entry.entry_rev, { source: "x" }, 400);
  await move(entry.entry_rev, { maturity: "Implémenté" });
  await move(entry.entry_rev, { maturity: "Réflexion" }, 409);
  let s = await state();
  entry = s.entries[0];
  assert.deepEqual([entry.entry_rev, entry.maturity, entry.title, entry.delivery], [2, "Implémenté", "Carte 0", "V2"]);
  assert.deepEqual(s.revisions.map((r) => [r.rev, r.origin]).sort(), [[1, "arbitrage"], [2, "direct"]]);

  // Hors périmètre : la livraison retombe à « À définir », sur la fiche et la mise à jour.
  await move(2, { scope: "Non inclus" });
  s = await state();
  assert.deepEqual([s.entries[0].scope, s.entries[0].delivery], ["Non inclus", "À définir"]);
  const open = s.proposals.find((x) => x.status === "pending");
  assert.deepEqual([open.base_rev, open.maturity, open.scope], [3, "Implémenté", "Non inclus"]);
  await call("/api/review", { ...open, status: "approved", wiki: true, ticket: false });
  s = await state();
  assert.deepEqual([s.entries[0].entry_rev, s.entries[0].title], [4, "Carte 0 revue"]);
});

test("fiche créée dans le wiki : source existante ou arbitrage du jour", async (t) => {
  const { call, state, seed } = testEnv(t);
  await seed(["pending"]);
  const source = (await state()).sources[0];
  const fiche = {
    title: "Clôture réservée",
    body: "Seul le responsable clôture.",
    category: "Décision métier",
    maturity: "Décidé",
    stakeholders: ["Client"],
  };
  await call("/api/wiki/create", { ...fiche, source: { id: source.id }, quote: "absente" }, 400);
  const a = await call("/api/wiki/create", { ...fiche, source: { id: source.id }, quote: "Point 0" });
  assert.equal(a.source, source.id);
  const b = await call("/api/wiki/create", { ...fiche, title: "Archivage" });
  const c = await call("/api/wiki/create", { ...fiche, title: "Purge" });
  // Les fiches du jour partagent la source « Arbitrage <nom> – <date> ».
  assert.equal(b.source, c.source);
  const s = await state();
  const day = s.sources.find((x) => x.id === b.source);
  assert.match(day.title, /^Arbitrage Cyril – \d+ \S+ \d{4}$/);
  assert.equal(day.kind, "Arbitrage");
  const text = (await call("/api/source?id=" + b.source)).transcript;
  assert.match(text, /Archivage[\s\S]*Purge/);
  assert.equal(s.entries.length, 3);
  assert.ok(s.revisions.every((r) => r.origin === "wiki" && r.rev === 1));
  assert.equal(s.entries.find((e) => e.title === "Archivage").quote, "");

  // Nom de l'arbitre réglé sur cette machine.
  await call("/api/me", { name: "Camille" });
  assert.equal((await state()).me, "Camille");
  const d = await call("/api/wiki/create", { ...fiche, title: "Export" });
  assert.match((await state()).sources.find((x) => x.id === d.source).title, /^Arbitrage Camille – /);
});

test("paramètres et catégorie de source", async (t) => {
  const { call, state } = testEnv(t);
  const saved = await call("/api/settings", {
    stakeholders: [" DSI ", "Métier", "DSI", ""],
    deliveries: ["Lot 1", "Lot 2"],
  });
  assert.deepEqual(saved.stakeholders, ["DSI", "Métier"]);
  assert.deepEqual(saved.deliveries, ["Lot 1", "Lot 2"]);
  assert.deepEqual(saved.priorities, ["P1", "P2", "P3"]);
  await call("/api/settings", { deliveries: ["À définir"] }, 400);
  assert.deepEqual((await state()).settings.stakeholders, ["DSI", "Métier"]);

  // Version en cours : une des livraisons.
  assert.equal(saved.currentDelivery, "");
  assert.equal((await call("/api/settings", { currentDelivery: "Lot 2" })).currentDelivery, "Lot 2");
  assert.equal((await state()).settings.currentDelivery, "Lot 2");
  await call("/api/settings", { currentDelivery: "Lot 9" }, 400);
  await call("/api/settings", { deliveries: ["Lot 1"], currentDelivery: "Lot 2" }, 400);
  assert.equal((await call("/api/settings", { deliveries: ["Lot 1", "Lot 3"] })).currentDelivery, "");
  assert.equal((await call("/api/settings", { deliveries: ["Lot 1", "Lot 2"] })).currentDelivery, "");
  await call("/api/settings", { currentDelivery: "Lot 1" });
  assert.equal((await call("/api/settings", { deliveries: ["Lot 2", "Lot 1"] })).currentDelivery, "Lot 1");
  assert.equal((await call("/api/settings", { currentDelivery: "" })).currentDelivery, "");

  await call("/api/import", { source: { title: "Devis", transcript: "Devis.", key_document: true }, points: [] });
  const [src] = (await state()).sources;
  await call("/api/sources/kind", { source: src.id, kind: "Document client" });
  assert.equal((await state()).sources[0].kind, "Document client");
  await call("/api/sources/kind", { source: src.id, kind: "Inconnue" }, 400);
});

test("migrations : livraison, « Non inclus », un ticket part d'une fiche, « Prêt à implémenter » devient « Décidé »", () => {
  const file = join(mkdtempSync(join(tmpdir(), "arbitr-")), "a.sqlite");
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE migrations(name TEXT PRIMARY KEY)");
  const files = readdirSync(new URL("../drizzle/", import.meta.url)).filter((f) => f < "0002");
  for (const f of files) {
    old.exec(readFileSync(new URL("../drizzle/" + f, import.meta.url), "utf8"));
    old.prepare("INSERT INTO migrations VALUES(?)").run(f);
  }
  old.exec(`INSERT INTO projects(id,name) VALUES('p','P');
    INSERT INTO sources(id,project,title,transcript,url,created,fingerprint) VALUES('s','p','S','x','','2026-01-01','f');
    INSERT INTO proposals(id,project,source,title,body,category,quote,version,scope,status,wiki,ticket,created)
    VALUES('a','p','s','A','A','Règle métier','x','V1','Hors devis','approved',1,0,'2026-01-02'),
    ('b','p','s','B','B','Règle métier','x','V2','Inclus','approved',0,1,'2026-01-03'),
    ('c','p','s','C','C','Question','x','À définir','À préciser','pending',1,0,'2026-01-04'),
    ('d','p','s','D','D','Décision métier','x','À définir','À préciser','pending',1,0,'2026-01-05'),
    ('f','p','s','F','F','Question','x','À définir','À préciser','approved',1,0,'2026-01-06');
    INSERT INTO entries(id,project,proposal,rev,wiki) VALUES('e','p','a',2,1),('q','p','f',1,1);
    INSERT INTO ticket_exports(id,project,exported_at,external_ref,export_requested) VALUES('b','p',NULL,NULL,'2026-01-03'),
    ('a','p',NULL,NULL,NULL);`);
  old.close();
  const db = database(file);
  const rows = db.prepare("SELECT id,category,delivery,scope,maturity,decided_at FROM proposals ORDER BY id").all().results;
  // « Décision métier » devient « Règle métier ». Les questions deviennent des
  // questions ouvertes : la carte à trancher est écartée, la fiche quitte le wiki.
  assert.deepEqual(
    rows.map((r) => [r.id, r.category, r.delivery, r.scope, r.maturity, r.id === "c" ? !!r.decided_at : r.decided_at]),
    [
      ["a", "Règle métier", "V1", "Non inclus", "Décidé", "2026-01-02"],
      ["b", "Règle métier", "V2", "Inclus", "Décidé", "2026-01-03"],
      ["c", "Question ouverte", "À définir", "", "", true],
      ["d", "Règle métier", "À définir", "À préciser", "Réflexion", null],
      ["f", "Question ouverte", "À définir", "", "", "2026-01-06"],
    ],
  );
  assert.equal(db.prepare("SELECT status FROM proposals WHERE id='c'").first().status, "rejected");
  assert.deepEqual(
    db.prepare("SELECT title,status,source FROM questions ORDER BY title").all().results.map((r) => ({ ...r })),
    [
      { title: "C", status: "open", source: "s" },
      { title: "F", status: "open", source: "s" },
    ],
  );
  // La carte mise dans Tickets sans être publiée devient une fiche ; son ticket la suit.
  // Un ticket ouvert sans création demandée disparaît.
  const entries = db.prepare("SELECT id,proposal,rev,wiki FROM entries ORDER BY proposal").all().results;
  assert.deepEqual(entries.map((e) => [e.proposal, e.rev, e.wiki]), [["a", 2, 1], ["b", 1, 1], ["f", 2, 0]]);
  assert.deepEqual(
    db.prepare("SELECT entry,rev,origin FROM revisions WHERE entry<>'q' ORDER BY rev DESC").all().results.map((r) => ({ ...r })),
    [
      { entry: "e", rev: 2, origin: "arbitrage" },
      { entry: entries[1].id, rev: 1, origin: "arbitrage" },
    ],
  );
  assert.deepEqual(
    db.prepare("SELECT id,entry,proposal,created FROM ticket_exports").all().results.map((r) => ({ ...r })),
    [{ id: "b", entry: entries[1].id, proposal: "b", created: "2026-01-03" }],
  );
  assert.equal(db.prepare("SELECT wiki FROM proposals WHERE id='b'").first().wiki, 1);
  // Identifiants : fiches publiées numérotées (WIKI-<n>), hors questions ; questions Q-<n>.
  assert.deepEqual(
    db.prepare("SELECT proposal,ref FROM entries ORDER BY proposal").all().results.map((r) => [r.proposal, r.ref]),
    [["a", 1], ["b", 2], ["f", null]],
  );
  assert.deepEqual(
    db.prepare("SELECT title,ref FROM questions ORDER BY title").all().results.map((r) => [r.title, r.ref]),
    [["C", 1], ["F", 2]],
  );
  db.close();
});

test("fiche Markdown : nouvelles propriétés, fiche d'une version antérieure lisible", () => {
  const e = {
    id: "x",
    revision: 3,
    title: "Export",
    body: "Export CSV.",
    category: "Règle métier",
    maturity: "Implémenté",
    priority: "P1",
    stakeholders: '["Client","DSI"]',
    scope: "Inclus",
    delivery: "V2",
    comment: "",
    source: { title: "Atelier", url: "", quote: "" },
  };
  const text = render(e);
  assert.match(text, /parties: \["Client","DSI"\]/);
  assert.match(text, /livraison: "V2"/);
  assert.match(text, /\*\*Source :\*\* Atelier/);
  const back = parse(text);
  assert.deepEqual(
    [back.maturity, back.priority, back.stakeholders, back.scope, back.delivery, back.body, back.quote],
    ["Implémenté", "P1", ["Client", "DSI"], "Inclus", "V2", "Export CSV.", ""],
  );
  assert.equal(parse(render({ ...e, maturity: "Prêt à implémenter" })).maturity, "Décidé");
  assert.doesNotMatch(render({ ...e, scope: "Non inclus" }), /livraison/);
  const legacy = parse(
    '---\narbitr: y\nrevision: 1\ncategorie: "Règle métier"\nversion: "V1"\nperimetre: "Hors devis"\nsource: "S"\n---\n\n# T\n\nCorps.\n\n> cite\n> — S\n',
  );
  assert.deepEqual(
    [legacy.scope, legacy.delivery, legacy.maturity, legacy.stakeholders, legacy.quote],
    ["Non inclus", "V1", undefined, undefined, "cite"],
  );
});

test("propriétés selon le type ; anciens types encore acceptés", async (t) => {
  const { call, state, tool } = testEnv(t);
  const transcript = "Un dossier est une demande. Qui valide ? Paiement par Stripe.";
  await tool("submit_proposals", {
    source: { title: "Atelier", transcript },
    points: [
      // Propriétés sans objet pour le type : ignorées.
      point("Dossier", "Un dossier est une demande.", {
        category: "Glossaire",
        maturity: "Décidé",
        scope: "Inclus",
        delivery: "V1",
        priority: "P1",
        stakeholders: ["Client"],
      }),
      point("Paiement", "Paiement par Stripe.", { category: "Décision projet", maturity: "Décidé", scope: "Inclus" }),
    ],
  });
  const cards = (await state()).proposals;
  const props = (c) => [c.category, c.maturity, c.priority, JSON.parse(c.stakeholders), c.scope, c.delivery];
  assert.deepEqual(cards.map(props), [
    ["Glossaire", "", "", [], "", "À définir"],
    ["Décision projet", "Décidé", "", [], "", "À définir"],
  ]);
  // Une question ouverte n'est pas une carte.
  await tool(
    "submit_proposals",
    { source: { title: "Atelier", transcript }, points: [point("Validation", "Qui valide ?", { category: "Question ouverte" })] },
    true,
  );
  // Type changé : les propriétés reprennent leurs valeurs par défaut.
  const glossary = cards.find((c) => c.title === "Dossier");
  await call("/api/review", { ...glossary, category: "Fonctionnalité", priority: "P1", status: "approved", wiki: true, ticket: false });
  const fiche = (await state()).entries[0];
  assert.deepEqual(props(fiche), ["Fonctionnalité", "Réflexion", "P1", [], "À préciser", "À définir"]);
  // Un glossaire n'a pas de ticket (pas de maturité).
  await call("/api/tickets/destination", { tool: "GitHub Issues", target: "acme/app" });
  await tool("submit_proposals", {
    source: { title: "Lexique", transcript: "Un client est une entreprise." },
    points: [point("Client", "Un client est une entreprise.", { category: "Glossaire" })],
  });
  const term = (await state()).proposals.find((c) => c.title === "Client");
  await call("/api/review", { ...term, status: "approved", wiki: true, ticket: true }, 409);
});

test("fiche Markdown : seules les propriétés du type ; anciens types lus", () => {
  const e = {
    id: "g",
    revision: 1,
    title: "Dossier",
    body: "Une demande.",
    category: "Glossaire",
    maturity: "",
    priority: "",
    stakeholders: "[]",
    scope: "",
    delivery: "À définir",
    comment: "",
    source: { title: "Atelier", url: "", quote: "" },
  };
  const text = render(e);
  assert.doesNotMatch(text, /maturite|priorite|parties|perimetre|livraison/);
  const back = parse(text);
  assert.deepEqual([back.category, back.maturity, back.scope], ["Glossaire", undefined, undefined]);
  const decision = render({ ...e, category: "Décision projet", maturity: "Décidé", priority: "P1", stakeholders: '["Client"]' });
  assert.match(decision, /priorite: "P1"/);
  assert.match(decision, /maturite: "Décidé"/);
  assert.doesNotMatch(decision, /perimetre/);
  assert.equal(parse(text.replace('"Glossaire"', '"Décision métier"')).category, "Règle métier");
  // Écrite avant : la maturité d'un glossaire est ignorée.
  const old = parse(text.replace('categorie: "Glossaire"', 'categorie: "Glossaire"\nmaturite: "Décidé"\nperimetre: "Inclus"'));
  assert.deepEqual([old.maturity, old.scope], [undefined, undefined]);
});
