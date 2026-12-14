import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { parse, syncWiki } from "../cli/wiki-files.mjs";
import { testEnv } from "./test-env.mjs";

test("commentaires : fil d'une carte puis de sa fiche, par un humain ou un agent", async (t) => {
  const { call, tool, state, seed } = testEnv(t);
  await seed(["pending", "pending"]);
  let [card, other] = (await state()).proposals;
  // Sur une carte à trancher, puis au moment de trancher.
  await call("/api/comments", { proposal: card.id, body: "  À confirmer avec le client.  " });
  await call("/api/comments", { proposal: card.id, body: " " }, 400);
  await tool("add_comment", { card: other.id, text: "Doublon probable avec l'autre carte." });
  card = (await state()).proposals.find((x) => x.id === card.id);
  await call("/api/review", { ...card, status: "approved", wiki: true, ticket: false, maturity: "Décidé", add_comment: "Validé en atelier." });
  await call("/api/comments", { proposal: card.id, body: "Trop tard." }, 409);
  const s = await state();
  const entry = s.entries.find((e) => e.id === card.id);
  assert.deepEqual(
    s.comments.filter((c) => c.entry === entry.entry_id).map((c) => [c.author, c.agent, c.body, c.rev]),
    [
      ["Cyril", 0, "À confirmer avec le client.", 1],
      ["Cyril", 0, "Validé en atelier.", 1],
    ],
  );
  // La carte non tranchée garde le sien, hors du wiki.
  assert.deepEqual(
    s.comments.filter((c) => c.proposal === other.id).map((c) => [c.author, c.agent, c.entry]),
    [["Agent", 1, null]],
  );

  // Sur la fiche : par son identifiant court ou son id ; un agent signe « Agent ».
  await call("/api/comments", { entry: "WIKI-1", body: "Vu avec la compta." });
  const added = await tool("add_comment", { fiche: "WIKI-1", text: "Implémenté dans src/a.js:12." });
  assert.deepEqual(added, { id: added.id, fiche: "WIKI-1", revision: 1 });
  await tool("add_comment", { fiche: entry.entry_id, text: "Test." });
  await tool("add_comment", { fiche: "WIKI-9", text: "Rien." }, true);
  await tool("add_comment", { text: "Sans cible." }, true);
  await tool("add_comment", { fiche: "WIKI-1", card: other.id, text: "Les deux." }, true);

  // Ils ne font pas de révision, et les agents les lisent avec la fiche.
  const [fiche] = await tool("read_wiki", {});
  assert.equal(fiche.revision, 1);
  assert.deepEqual(
    fiche.comments.map((c) => [c.author, c.text]),
    [
      ["Cyril", "À confirmer avec le client."],
      ["Cyril", "Validé en atelier."],
      ["Cyril", "Vu avec la compta."],
      ["Agent", "Implémenté dans src/a.js:12."],
      ["Agent", "Test."],
    ],
  );
  // Le runner (vérification du code) reçoit le fil.
  await call("/api/checks/request", { id: card.id });
  const [check] = await tool("list_pending_code_checks", {});
  assert.match(check.review_note, /^Cyril : À confirmer avec le client\.\nCyril : Validé en atelier\.\n/);
  assert.match(check.review_note, /Agent : Test\.$/);
});

function repo() {
  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "@acme/portail-client" }));
  return root;
}
async function setup(t, name, root = repo()) {
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const post = async (path, body) => {
    const res = await p.call(path, body);
    const data = await res.json();
    assert.equal(res.status, 200, JSON.stringify(data));
    return data;
  };
  await post("/api/me", { name });
  const dir = join(root, "docs/arbitr");
  return {
    p,
    dir,
    post,
    state: async () => (await p.call("/api/state")).json(),
    read: (file) => readFileSync(join(dir, file), "utf8"),
    sync: () => syncWiki(p, (...m) => console.log("[sync]", ...m)),
  };
}

test("commentaires dans le dépôt : publiés dans la fiche, fusionnés entre postes", async (t) => {
  const a = await setup(t, "Alice");
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Seul le responsable clôture." },
    points: [{ title: "Clôture", body: "Seul le responsable clôture.", category: "Règle métier", quote: "Seul le responsable clôture." }],
  });
  const [card] = (await a.state()).proposals;
  await a.post("/api/review", { ...card, status: "approved", wiki: true, ticket: false, maturity: "Décidé", add_comment: "Validé.\n\nVoir le devis." });
  await a.sync();
  let file = a.read("cloture.md");
  assert.match(
    file,
    /\n## Commentaires\n\n\*\*Alice\*\* · \d\d\/\d\d\/\d{4} · révision 1 <!-- arbitr-commentaire id=\S+ date=\S+ rev=1 -->\n\nValidé\.\n\nVoir le devis\.\n$/,
  );
  // Relecture : le commentaire, hors du contenu de la fiche.
  const read = parse(file);
  assert.equal(read.body, "Seul le responsable clôture.");
  assert.deepEqual(read.comments.map((c) => [c.author, c.agent, c.rev, c.body]), [["Alice", false, 1, "Validé.\n\nVoir le devis."]]);
  assert.equal(await a.sync(), 0);

  // Un collègue récupère le dépôt, et chacun commente de son côté.
  const b = await setup(t, "Bruno");
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  const entry = (await b.state()).entries[0].entry_id;
  assert.deepEqual((await b.state()).comments.map((c) => c.body), ["Validé.\n\nVoir le devis."]);
  await a.post("/api/comments", { entry, body: "Côté Alice." });
  await a.p.tool("add_comment", { fiche: "WIKI-1", text: "Constat de l'agent." });
  await b.post("/api/comments", { entry, body: "Côté Bruno." });
  await a.sync();
  await b.sync();
  // Le fichier d'Alice arrive chez Bruno (git) : les deux fils se rejoignent.
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  const merged = b.read("cloture.md");
  const thread = parse(merged).comments;
  assert.deepEqual(
    thread.map((c) => [c.author, c.agent, c.body]).sort(),
    [
      ["Agent", true, "Constat de l'agent."],
      ["Alice", false, "Côté Alice."],
      ["Alice", false, "Validé.\n\nVoir le devis."],
      ["Bruno", false, "Côté Bruno."],
    ],
  );
  // Dans l'ordre chronologique.
  assert.deepEqual(thread.map((c) => c.created), thread.map((c) => c.created).sort());
  assert.equal(parse(merged).revision, 1);
  assert.equal((await b.state()).proposals.filter((x) => x.status === "pending").length, 0);
  // Retour chez Alice : rien de plus à écrire ensuite.
  cpSync(b.dir, a.dir, { recursive: true });
  await a.sync();
  assert.equal(a.read("cloture.md"), merged);
  assert.equal(await a.sync(), 0);
  assert.equal((await a.state()).comments.length, 4);

  // Fiche écrite par une version antérieure : sa note d'arbitrage devient un commentaire.
  writeFileSync(
    join(a.dir, "ancienne.md"),
    [
      "---",
      "arbitr: ancienne-fiche",
      "revision: 1",
      'categorie: "Règle métier"',
      'maturite: "Décidé"',
      'source: "Atelier"',
      "---",
      "",
      "# Ancienne",
      "",
      "Une règle.",
      "",
      "**Source :** Atelier",
      "",
      "**Note d'arbitrage :** Ligne 1",
      "ligne 2",
      "",
    ].join("\n"),
  );
  await a.sync();
  const old = (await a.state()).comments.filter((c) => c.entry === "ancienne-fiche");
  assert.deepEqual(old.map((c) => [c.id, c.author, c.body, c.created]), [["note-ancienne-fiche", "", "Ligne 1\nligne 2", ""]]);
  const rewritten = a.read("ancienne.md");
  assert.doesNotMatch(rewritten, /\*\*Note d'arbitrage :\*\*/);
  assert.match(rewritten, /## Commentaires\n\n\*\*Note d'arbitrage\*\* <!-- arbitr-commentaire id=note-ancienne-fiche -->\n\nLigne 1\nligne 2\n$/);
  assert.equal(await a.sync(), 0);
});
