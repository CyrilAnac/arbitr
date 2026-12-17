import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { syncWiki } from "../cli/wiki-files.mjs";

async function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "@acme/portail-client" }));
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const post = async (path, body, expected = 200) => {
    const res = await p.call(path, body);
    const json = await res.json();
    assert.equal(res.status, expected, JSON.stringify(json));
    return json;
  };
  const state = async () => (await p.call("/api/state")).json();
  const dir = join(root, "docs/arbitr");
  const read = (file) => readFileSync(join(dir, file), "utf8");
  const sync = () => syncWiki(p, () => {});
  // Une carte validée avec les propriétés données ; rend sa fiche.
  async function fiche(title, props) {
    await p.tool("submit_proposals", {
      source: { title: "Atelier", transcript: title },
      points: [{ title, body: title + ".", category: "Fonctionnalité", quote: title }],
    });
    const card = (await state()).proposals.find((x) => x.title === title && x.status === "pending");
    await post("/api/review", { ...card, outcome: "wiki", ...props });
    return (await state()).entries.find((e) => e.title === title);
  }
  return { p, post, state, dir, read, sync, fiche };
}

test("évolutions : hors du wiki, rangées par jalon, ni ticket ni vérification, incluses vers le wiki", async (t) => {
  const r = await setup(t);
  await r.p.tool("set_ticket_destination", { tool: "GitHub Issues", target: "acme/app" });
  await r.fiche("Export CSV", { maturity: "Décidé", scope: "Inclus" });
  const mobile = await r.fiche("Application mobile", { maturity: "Décidé", scope: "Évolution", milestone: "V2" });
  // Sans périmètre indiqué : évolution au jalon « À préciser ».
  const sso = await r.fiche("Connexion SSO", { maturity: "Décidé" });
  assert.deepEqual([sso.scope, sso.milestone], ["Évolution", "À préciser"]);
  // En réflexion, le périmètre ne range pas la fiche : elle reste en réflexion.
  await r.fiche("Signature électronique", { maturity: "Réflexion", scope: "Évolution" });
  await r.sync();

  // Dossier evolutions/, ligne sous le titre, index par jalon ; le wiki y renvoie.
  assert.ok(existsSync(join(r.dir, "export-csv.md")));
  assert.ok(existsSync(join(r.dir, "reflexion/signature-electronique.md")));
  const file = r.read("evolutions/application-mobile.md");
  assert.match(file, /^perimetre: "Évolution"$/m);
  assert.match(file, /^jalon: "V2"$/m);
  assert.doesNotMatch(file, /livraison/);
  assert.match(file, /\*\*Évolution\*\* · jalon V2 : hors du périmètre facturé, ne pas implémenter\./);
  const index = r.read("evolutions/README.md");
  assert.ok(index.indexOf("## Jalon À préciser") < index.indexOf("## Jalon V2"));
  assert.match(index, /## Jalon V2\n\n- WIKI-\d+ · \[Application mobile\]\(application-mobile\.md\)/);
  assert.match(r.read("README.md"), /Les évolutions \(2\).*\[evolutions\/README\.md\]\(evolutions\/README\.md\)/);
  assert.doesNotMatch(r.read("README.md"), /Application mobile/);
  // Relu tel quel : pas de retouche à arbitrer.
  await r.sync();
  assert.equal((await r.state()).proposals.filter((x) => x.status === "pending").length, 0);

  // Agents : statut « évolution » avec son jalon, après les fiches en vigueur.
  const wiki = await r.p.tool("read_wiki", {});
  assert.deepEqual(
    wiki.map((e) => [e.title, e.status, e.milestone]),
    [
      ["Export CSV", "en vigueur", undefined],
      ["Signature électronique", "en réflexion", "À préciser"],
      ["Application mobile", "évolution", "V2"],
      ["Connexion SSO", "évolution", "À préciser"],
    ],
  );

  // Ni ticket ni vérification du code pour une évolution.
  assert.match((await r.post("/api/tickets/create", { entry: mobile.entry_id }, 409)).error, /Évolution/);
  await r.post("/api/tickets/link", { entry: mobile.entry_id, tool: "Jira", reference: "APP-1" }, 409);
  await r.post("/api/checks/request", { id: mobile.id }, 404);

  // Jalon inconnu refusé ; jalon changé (glissé dans la vue Évolutions).
  await r.post("/api/wiki/update", { entry: mobile.entry_id, base_rev: mobile.entry_rev, changes: { milestone: "V9" } }, 400);
  await r.post("/api/wiki/update", { entry: mobile.entry_id, base_rev: mobile.entry_rev, changes: { milestone: "V3" } });
  await r.sync();
  assert.match(r.read("evolutions/application-mobile.md"), /^jalon: "V3"$/m);

  // Incluse au périmètre : le fichier rejoint le wiki, sous le même identifiant ; ticket possible.
  let e = (await r.state()).entries.find((x) => x.entry_id === mobile.entry_id);
  await r.post("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes: { scope: "Inclus" } });
  await r.sync();
  assert.ok(!existsSync(join(r.dir, "evolutions/application-mobile.md")));
  const included = r.read("application-mobile.md");
  assert.match(included, new RegExp("^ref: WIKI-" + mobile.ref + "$", "m"));
  assert.doesNotMatch(included, /jalon|Évolution/);
  await r.post("/api/tickets/create", { entry: mobile.entry_id });

  // Dernière évolution incluse : l'index des évolutions disparaît.
  e = (await r.state()).entries.find((x) => x.entry_id === sso.entry_id);
  await r.post("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes: { scope: "Inclus" } });
  await r.sync();
  assert.ok(!existsSync(join(r.dir, "evolutions/README.md")));
  assert.doesNotMatch(r.read("README.md"), /evolutions/);
});

test("jalons : paramétrables à part des livraisons", async (t) => {
  const r = await setup(t);
  const saved = await r.post("/api/settings", { milestones: ["T1", "T2"] });
  assert.deepEqual([saved.milestones, saved.deliveries], [["T1", "T2"], ["V1", "V2", "V3"]]);
  await r.post("/api/settings", { milestones: ["À préciser"] }, 400);
  const e = await r.fiche("Portail partenaires", { maturity: "Décidé", scope: "Évolution", milestone: "T2" });
  assert.equal(e.milestone, "T2");
  // Une livraison n'est pas un jalon.
  await r.post("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes: { milestone: "V1" } }, 400);
});
