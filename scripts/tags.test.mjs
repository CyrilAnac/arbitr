import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testEnv } from "./test-env.mjs";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { render, parse, syncWiki } from "../cli/wiki-files.mjs";

const transcript = "Paiement par carte. Relance après 7 jours. Le mandat désigne le contrat.";
const points = [
  { title: "Paiement", body: "Carte.", category: "Fonctionnalité", quote: "Paiement par carte.", tags: ["Paiement", "#Espace  client", "paiement"] },
  { title: "Relance", body: "7 jours.", category: "Règle métier", quote: "Relance après 7 jours.", tags: ["relances"] },
  { title: "Mandat", body: "Le contrat.", category: "Glossaire", quote: "Le mandat désigne le contrat.", tags: ["contrat"] },
];

test("tags : normalisés, pour tous les types, suggérés aux agents, filtrés dans read_wiki", async (t) => {
  const { call, tool, state } = testEnv(t);
  const refused = await call(
    "/api/import",
    { source: { title: "Atelier", transcript }, points: [{ ...points[0], tags: ["x".repeat(41)] }] },
    400,
  );
  assert.match(refused.error, /Tag trop long/);

  // Aucun tag dans le wiki : le schéma le dit.
  const tools = async () =>
    (await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).result.tools.find((x) => x.name === "submit_proposals")
      .inputSchema.properties.points.items.properties.tags.description;
  assert.match(await tools(), /Aucun tag dans le wiki/);

  await tool("submit_proposals", { source: { title: "Atelier", transcript }, points });
  let cards = (await state()).proposals;
  const byTitle = (title) => cards.find((c) => c.title === title);
  assert.deepEqual(JSON.parse(byTitle("Paiement").tags), ["paiement", "espace client"]);
  assert.deepEqual(JSON.parse(byTitle("Mandat").tags), ["contrat"]);

  // L'arbitre retouche les tags avant de publier.
  for (const c of cards)
    await call("/api/review", {
      ...c,
      tags: c.title === "Relance" ? ["paiement", "relances"] : c.tags,
      status: "approved",
      wiki: true,
      ticket: false,
    });
  assert.match(await tools(), /Tags du wiki : « paiement », « contrat »/);

  const wiki = await tool("read_wiki", {});
  assert.deepEqual(
    wiki.map((e) => [e.title, e.tags]).sort(),
    [
      ["Mandat", ["contrat"]],
      ["Paiement", ["paiement", "espace client"]],
      ["Relance", ["paiement", "relances"]],
    ],
  );
  assert.deepEqual((await tool("read_wiki", { tag: "Paiement" })).map((e) => e.title).sort(), ["Paiement", "Relance"]);
  assert.deepEqual((await tool("read_wiki", { query: "espace client" })).map((e) => e.title), ["Paiement"]);

  // Tags changés sur la fiche publiée : nouvelle révision ; la mise à jour en attente suit.
  let entry = (await state()).entries.find((e) => e.title === "Relance");
  await tool("submit_proposals", {
    source: { title: "Suite", transcript: "Relance après 10 jours." },
    points: [{ title: "Relance", body: "10 jours.", category: "Règle métier", quote: "Relance après 10 jours.", target: entry.entry_id, base_rev: entry.entry_rev }],
  });
  await call("/api/wiki/update", { entry: entry.entry_id, base_rev: entry.entry_rev, changes: { tags: ["Relances"] } });
  let s = await state();
  entry = s.entries.find((e) => e.title === "Relance");
  assert.deepEqual([entry.entry_rev, JSON.parse(entry.tags)], [2, ["relances"]]);
  const open = s.proposals.find((p) => p.status === "pending");
  assert.deepEqual([open.base_rev, JSON.parse(open.tags)], [2, ["relances"]]);
  const history = await call("/api/wiki/history?entry=" + entry.entry_id);
  assert.deepEqual(history.revisions.map((r) => JSON.parse(r.tags)), [["relances"], ["paiement", "relances"]]);

  // Archiver garde les tags.
  await call("/api/wiki/archive", { entry: entry.entry_id, base_rev: 2, archived: true });
  entry = (await state()).entries.find((e) => e.title === "Relance");
  assert.deepEqual([entry.entry_rev, JSON.parse(entry.tags)], [3, ["relances"]]);

  // Fiche créée dans le wiki, avec des tags.
  await call("/api/wiki/create", { title: "Stripe", body: "Paiement via Stripe.", category: "Décision projet", maturity: "Décidé", tags: ["paiement"] });
  assert.deepEqual(JSON.parse((await state()).entries.find((e) => e.title === "Stripe").tags), ["paiement"]);
});

test("tags dans le fichier Markdown : ligne seulement s'il y en a, lus normalisés", () => {
  const e = {
    id: "x",
    revision: 1,
    title: "Export",
    body: "Export CSV.",
    category: "Glossaire",
    comment: "",
    tags: '["export","espace client"]',
    source: { title: "Atelier", url: "", quote: "" },
  };
  assert.match(render(e), /^tags: \["export","espace client"\]$/m);
  assert.deepEqual(parse(render(e)).tags, ["export", "espace client"]);
  assert.doesNotMatch(render({ ...e, tags: "[]" }), /tags:/);
  assert.deepEqual(parse(render({ ...e, tags: "[]" })).tags, []);
  const hand = render(e).replace(/^tags: .*$/m, "tags: Export, #Espace  Client, export");
  assert.deepEqual(parse(hand).tags, ["export", "espace client"]);
});

test("tags retouchés dans le dépôt : soumis à l'arbitrage, puis écrits", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "essai" }));
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const state = async () => (await p.call("/api/state")).json();
  const sync = () => syncWiki(p, () => {});
  const dir = join(root, "docs/arbitr");
  await p.tool("submit_proposals", { source: { title: "Atelier", transcript }, points: [points[1]] });
  const card = (await state()).proposals[0];
  await p.call("/api/review", { ...card, maturity: "Décidé", status: "approved", wiki: true, ticket: false });
  await sync();
  const file = join(dir, readdirSync(dir).find((f) => f.endsWith(".md") && f !== "README.md"));
  assert.match(readFileSync(file, "utf8"), /^tags: \["relances"\]$/m);
  // Une synchronisation de plus ne change rien.
  assert.equal(await sync(), 0);

  writeFileSync(file, readFileSync(file, "utf8").replace(/^tags: .*$/m, 'tags: ["Relances","Impayés"]'));
  await sync();
  const edit = (await state()).proposals.find((x) => x.origin === "repo" && x.status === "pending");
  assert.deepEqual(JSON.parse(edit.tags), ["relances", "impayés"]);
  await p.call("/api/review", { ...edit, status: "approved", wiki: true, ticket: false });
  await sync();
  assert.match(readFileSync(file, "utf8"), /^tags: \["relances","impayés"\]$/m);
  assert.equal(await sync(), 0);
});
