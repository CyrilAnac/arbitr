import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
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
  // Une carte validée avec la maturité et le périmètre donnés ; rend sa fiche.
  async function fiche(title, quote, maturity, scope = "Inclus") {
    await p.tool("submit_proposals", {
      source: { title: "Atelier", transcript: quote },
      points: [{ title, body: title + ".", category: "Règle métier", quote }],
    });
    const card = (await state()).proposals.find((x) => x.title === title && x.status === "pending");
    await post("/api/review", { ...card, outcome: "wiki", maturity, scope });
    return (await state()).entries.find((e) => e.title === title);
  }
  return { root, p, post, state, dir, read, sync, fiche };
}

test("fiches en réflexion : rangées à part, décidées vers le wiki sous le même identifiant", async (t) => {
  const r = await setup(t);
  const git = (...args) => execFileSync("git", args, { cwd: r.root, encoding: "utf8" });
  git("init", "-q");
  const commit = () => {
    git("add", "-A");
    git("-c", "user.name=Alice", "-c", "user.email=test@example.org", "commit", "-q", "-m", "Wiki");
  };
  await r.fiche("Export mensuel", "L'export est mensuel.", "Décidé");
  const idea = await r.fiche("Relance automatique", "Une relance automatique, peut-être.", "Réflexion");
  await r.sync();
  commit();

  // En réflexion : sous-dossier, bandeau, index à part ; le wiki y renvoie.
  assert.ok(existsSync(join(r.dir, "export-mensuel.md")));
  assert.ok(!existsSync(join(r.dir, "relance-automatique.md")));
  const file = r.read("reflexion/relance-automatique.md");
  assert.match(file, /^ref: WIKI-2$/m);
  assert.match(file, /\*\*En réflexion\*\* : rien n'est décidé, ne pas implémenter\./);
  const index = r.read("README.md");
  assert.match(index, /WIKI-1 · \[Export mensuel\]\(export-mensuel\.md\)/);
  assert.doesNotMatch(index, /Relance automatique/);
  assert.match(index, /Les fiches en réflexion \(1\).*\[reflexion\/README\.md\]\(reflexion\/README\.md\)/);
  assert.match(r.read("reflexion/README.md"), /WIKI-2 · \[Relance automatique\]\(relance-automatique\.md\)/);
  // Relu tel quel : pas de retouche à arbitrer.
  await r.sync();
  assert.equal((await r.state()).proposals.filter((x) => x.status === "pending").length, 0);

  // Décidée : le fichier rejoint le wiki, même identifiant ; l'index de la réflexion disparaît.
  await r.post("/api/wiki/update", { entry: idea.entry_id, base_rev: idea.entry_rev, changes: { maturity: "Décidé" } });
  await r.sync();
  commit();
  assert.ok(!existsSync(join(r.dir, "reflexion/relance-automatique.md")));
  assert.ok(!existsSync(join(r.dir, "reflexion/README.md")));
  const decided = r.read("relance-automatique.md");
  assert.match(decided, /^ref: WIKI-2$/m);
  assert.doesNotMatch(decided, /En réflexion/);
  assert.doesNotMatch(r.read("README.md"), /reflexion/);
  // L'historique suit le fichier d'un dossier à l'autre.
  const history = await (await r.p.call("/api/wiki/history?entry=" + idea.entry_id)).json();
  assert.deepEqual(
    history.revisions.filter((v) => v.committed).map((v) => v.rev),
    [2, 1],
  );

  // Fichier rangé à la main dans le mauvais dossier : remis à sa place.
  renameSync(join(r.dir, "export-mensuel.md"), join(r.dir, "reflexion/export-mensuel.md"));
  await r.sync();
  assert.ok(existsSync(join(r.dir, "export-mensuel.md")));
  assert.ok(!existsSync(join(r.dir, "reflexion/export-mensuel.md")));
});

test("agents : statut en réflexion, questions liées à une fiche, pas de vérification du code", async (t) => {
  const r = await setup(t);
  const live = await r.fiche("Export mensuel", "L'export est mensuel.", "Décidé");
  const idea = await r.fiche("Relance automatique", "Une relance automatique, peut-être.", "Réflexion");
  const archived = await r.fiche("Fax", "Envoi par fax.", "Décidé");
  await r.post("/api/wiki/archive", { entry: archived.entry_id, base_rev: archived.entry_rev, archived: true });

  // Question rattachée par son identifiant WIKI-<n> ; fiche inconnue refusée.
  await assert.rejects(
    r.p.tool("open_questions", { questions: [{ question: "Délai ?", context: "x", fiche: "WIKI-99" }] }),
    /fiche « WIKI-99 » inconnue/,
  );
  await r.p.tool("open_questions", {
    questions: [{ question: "Quel délai avant la relance ?", context: "Le compte rendu ne le dit pas.", fiche: "WIKI-2" }],
  });
  const wiki = await r.p.tool("read_wiki", {});
  assert.deepEqual(
    wiki.map((e) => [e.title, e.status]),
    [
      ["Export mensuel", "en vigueur"],
      ["Relance automatique", "en réflexion"],
      ["Fax", "archivée"],
    ],
  );
  assert.deepEqual(wiki[1].open_questions, [{ ref: "Q-1", question: "Quel délai avant la relance ?" }]);
  assert.equal(wiki[0].open_questions, undefined);
  assert.equal((await r.p.tool("list_questions", {}))[0].fiche, "WIKI-2");

  // Question rattachée depuis l'interface, puis détachée ; sa réponse cite la fiche.
  let q = (await r.state()).questions[0];
  assert.equal(q.entry, idea.entry_id);
  await r.post("/api/questions/update", { id: q.id, rev: q.rev, entry: live.entry_id });
  q = (await r.state()).questions[0];
  assert.equal(q.entry, live.entry_id);
  await r.post("/api/questions/update", { id: q.id, rev: q.rev, entry: idea.entry_id });
  q = (await r.state()).questions[0];
  const answered = await r.post("/api/questions/answer", { id: q.id, rev: q.rev, answer: "Sept jours." });
  const source = await (await r.p.call("/api/source?id=" + answered.source)).json();
  assert.match(source.transcript, /^Fiche concernée : WIKI-2 – Relance automatique$/m);

  // Une fiche en réflexion n'est pas vérifiée dans le code ; décidée, elle l'est.
  const card = (id) => r.state().then((s) => s.entries.find((e) => e.entry_id === id));
  await r.post("/api/checks/request", { id: (await card(idea.entry_id)).id }, 404);
  await r.post("/api/checks/request", { id: live.id });
  assert.deepEqual((await r.p.tool("list_pending_code_checks", {})).map((c) => c.title), ["Export mensuel"]);
});
