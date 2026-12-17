import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { parseSource, syncWiki } from "../cli/wiki-files.mjs";
import { excerptGap, excerpts } from "../shared/model.js";

async function setup(t, name, root = mkdtempSync(join(tmpdir(), "arbitr-"))) {
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "@acme/portail-client" }));
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const post = async (path, body, expected = 200) => {
    const res = await p.call(path, body);
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
  };
  await post("/api/me", { name });
  const dir = join(root, "docs/arbitr"),
    sdir = join(dir, "sources");
  const state = async () => (await p.call("/api/state")).json();
  return {
    p,
    root,
    dir,
    sdir,
    post,
    state,
    source: async (title) => (await state()).sources.find((s) => s.title === title),
    read: async (id) => post("/api/source?id=" + encodeURIComponent(id)),
    files: () => (existsSync(sdir) ? readdirSync(sdir).sort() : []),
    file: (name) => readFileSync(join(sdir, name), "utf8"),
    sync: () => syncWiki(p, (...m) => console.log("[sync]", ...m)),
  };
}
// Un collègue reçoit le dossier du wiki par git.
const pull = (from, to) => {
  rmSync(to.dir, { recursive: true, force: true });
  cpSync(from.dir, to.dir, { recursive: true });
};

const meeting = [
  "Bonjour à tous, on commence par la météo du projet.",
  "Tout va bien côté planning.",
  "",
  "Point relances : le client veut une relance automatique à J+7.",
  "Il faudra aussi prévenir le gestionnaire.",
  "",
  "On parle ensuite du repas de fin d'année, rien à voir.",
  "Les pizzas étaient bonnes.",
  "",
  "Dernier point : l'export CSV doit inclure les dossiers clos.",
].join("\n");

test("extraits : citations étendues à leurs lignes, passages fusionnés, coupures marquées", () => {
  const text = "a".repeat(400) + "\nPremière ligne utile.\nSuite.\n" + "b".repeat(400) + "\nAutre citation ici.\n" + "c".repeat(400);
  const out = excerpts(text, ["ligne utile", "Autre citation", "absente", "ligne utile"], 50);
  assert.equal(
    out,
    [excerptGap, "Première ligne utile.\nSuite.", excerptGap, "Autre citation ici.", excerptGap].join("\n\n"),
  );
  // Sans retour à la ligne : des phrases entières.
  const flat = "Avant. ".repeat(60) + "La règle tient ici. Après. " + "Encore. ".repeat(60);
  assert.equal(excerpts(flat, ["règle tient"], 20), [excerptGap, "Avant. Avant. La règle tient ici. Après.", excerptGap].join("\n\n"));
  // Le passage reste dans son paragraphe.
  assert.equal(excerpts("Avant.\n\nLa règle.\n\nAprès.", ["règle"]), [excerptGap, "La règle.", excerptGap].join("\n\n"));
  // Tout le texte cité : aucune coupure.
  assert.equal(excerpts("Court.", ["Court."]), "Court.");
  assert.equal(excerpts("Court.", []), "");
});

test("sources partagées par git : extraits, texte entier, locale ; reçues sur un autre poste", async (t) => {
  const a = await setup(t, "Alice");
  // Compte rendu analysé : partagé en extraits par défaut.
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier relances", transcript: meeting, url: "https://exemple.fr/atelier" },
    points: [
      { title: "Relance à J+7", body: "Relance automatique à J+7.", category: "Règle métier", quote: "une relance automatique à J+7" },
    ],
  });
  // Devis : document clé, en entier. Contrat : local.
  await a.p.tool("submit_proposals", { source: { title: "Devis", transcript: "Le devis inclut les relances.", key_document: true } });
  await a.p.tool("submit_proposals", {
    source: { title: "Contrat", transcript: "Clause confidentielle : pénalités de 10 %.", key_document: true, sharing: "local" },
  });
  const atelier = await a.source("Atelier relances");
  assert.deepEqual([atelier.sharing, atelier.author, !!atelier.analyzed_at], ["excerpts", "Alice", true]);
  assert.equal((await a.source("Devis")).sharing, "full");
  assert.equal((await a.read(atelier.id)).excerpts, 1);
  const card = (await a.state()).proposals[0];
  await a.post("/api/review", { ...card, outcome: "wiki", maturity: "Décidé", scope: "Inclus" });
  await a.sync();
  assert.deepEqual(a.files(), ["README.md", "atelier-relances.md", "devis.md"]);
  const file = a.file("atelier-relances.md");
  assert.equal(
    file,
    [
      "---",
      "arbitr: " + atelier.id,
      "revision: " + parseSource(file).revision,
      'partage: "extraits"',
      'lien: "https://exemple.fr/atelier"',
      'deposee: "' + atelier.created + '"',
      'par: "Alice"',
      'analysee: "' + atelier.analyzed_at + '"',
      'empreinte: "' + atelier.id + '"',
      "---",
      "",
      "# Atelier relances",
      "",
      "**Extraits** : passages cités par les cartes et les questions, avec leur contexte · déposée le " +
        new Date(atelier.created).toISOString().slice(0, 10).split("-").reverse().join("/") +
        " par Alice · cartes proposées le " +
        new Date(atelier.analyzed_at).toISOString().slice(0, 10).split("-").reverse().join("/") +
        " · texte entier : [source originale](https://exemple.fr/atelier).",
      "",
      excerptGap,
      "",
      "Point relances : le client veut une relance automatique à J+7.\nIl faudra aussi prévenir le gestionnaire.",
      "",
      excerptGap,
      "",
    ].join("\n"),
  );
  assert.doesNotMatch(file, /pizzas/);
  assert.match(a.file("devis.md"), /partage: "entier"\ncategorie|partage: "entier"\ndocument_cle: true/);
  assert.match(a.file("devis.md"), /\n\nLe devis inclut les relances\.\n$/);
  assert.match(a.file("README.md"), /## Documents clés\n\n- \[Devis\]\(devis\.md\) · .*\n\n## Sans catégorie\n\n- \[Atelier relances\]\(atelier-relances\.md\) · .* · extraits\n/);
  // La fiche renvoie au fichier de sa source.
  const fiche = readFileSync(join(a.dir, "relance-a-j-7.md"), "utf8");
  assert.match(fiche, /\nsource_id: "[0-9a-f]+"\n/);
  assert.match(fiche, /\n> — \[Atelier relances\]\(sources\/atelier-relances\.md\)\n/);
  assert.match(readFileSync(join(a.dir, "README.md"), "utf8"), /Les sources du projet \(2\), en texte entier ou en extraits : \[sources\/README\.md\]/);
  assert.equal(await a.sync(), 0);

  // Un collègue reçoit le dépôt.
  const b = await setup(t, "Bruno");
  pull(a, b);
  await b.sync();
  const got = await b.source("Atelier relances");
  assert.deepEqual([got.id, got.sharing, got.received, got.author], [atelier.id, "excerpts", "excerpts", "Alice"]);
  assert.equal((await b.source("Devis")).received, "full");
  assert.equal(await b.source("Contrat"), undefined);
  const read = await b.p.tool("read_source", { source: atelier.id });
  assert.match(read.text, /relance automatique à J\+7/);
  assert.doesNotMatch(read.text, /pizzas/);
  assert.match(read.partial, /Extraits reçus du dépôt : le texte entier est sur le poste qui l'a déposée \(Alice\), ou à son lien\./);
  assert.deepEqual(
    (await b.p.tool("list_sources")).map((s) => [s.title, s.sharing, s.received]),
    [["Devis", "full", "full"], ["Atelier relances", "excerpts", "excerpts"]],
  );
  // Des extraits ne s'analysent pas, ni ne se republient en entier.
  await b.post("/api/sources/analyze", { source: atelier.id }, 409);
  await b.post("/api/sources/sharing", { source: atelier.id, sharing: "full" }, 400);
  assert.equal((await b.state()).entries[0].source, atelier.id);
  assert.equal(readFileSync(join(b.dir, "relance-a-j-7.md"), "utf8"), fiche);
  assert.equal(await b.sync(), 0);

  // B en fait un document clé : A le reçoit, son texte reste le sien.
  await b.post("/api/sources/key", { source: atelier.id, key_document: true });
  await b.sync();
  assert.match(b.file("atelier-relances.md"), /document_cle: true/);
  pull(b, a);
  await a.sync();
  const again = await a.source("Atelier relances");
  assert.deepEqual([again.key_document, again.received], [1, null]);
  assert.match((await a.read(atelier.id)).transcript, /pizzas/);
  assert.equal(await a.sync(), 0);

  // A propose une autre carte : les extraits s'allongent, B les reçoit.
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier relances", transcript: meeting, url: "https://exemple.fr/atelier" },
    points: [{ title: "Export des dossiers clos", body: "Export CSV.", category: "Fonctionnalité", quote: "l'export CSV doit inclure les dossiers clos" }],
  });
  await a.sync();
  assert.match(a.file("atelier-relances.md"), /dossiers clos\.\n$/);
  pull(a, b);
  await b.sync();
  assert.match((await b.read(atelier.id)).transcript, /dossiers clos/);
  assert.equal(await b.sync(), 0);

  // A la rend locale : son fichier quitte le dépôt ; chez B aussi, avec ce qu'il en avait.
  const old = a.file("atelier-relances.md");
  await a.post("/api/sources/sharing", { source: atelier.id, sharing: "local" });
  await a.sync();
  assert.deepEqual(a.files(), ["README.md", "devis.md"]);
  assert.match(readFileSync(join(a.dir, "relance-a-j-7.md"), "utf8"), /\n> — Atelier relances\n/);
  pull(a, b);
  await b.sync();
  assert.deepEqual([(await b.source("Atelier relances")).sharing, (await b.read(atelier.id)).transcript.includes("J+7")], ["local", true]);
  assert.equal(await b.sync(), 0);
  // Un ancien fichier revenu par git est retiré de nouveau.
  writeFileSync(join(a.sdir, "atelier-relances.md"), old);
  await a.sync();
  assert.ok(!existsSync(join(a.sdir, "atelier-relances.md")));

  // B dépose le même compte rendu en entier : ce poste en a désormais le texte.
  await b.post("/api/sources/upload", { title: "Atelier relances", text: meeting, url: "https://exemple.fr/atelier" });
  const full = await b.source("Atelier relances");
  assert.equal(full.received, null);
  assert.match((await b.read(atelier.id)).transcript, /pizzas/);
});

test("source connue par une fiche seulement, puis partagée ; fichier retiré du dépôt puis revenu", async (t) => {
  const a = await setup(t, "Alice");
  await a.p.tool("submit_proposals", {
    source: { title: "Notes", transcript: "La purge a lieu chaque nuit.", sharing: "local" },
    points: [{ title: "Purge nocturne", body: "Purge chaque nuit.", category: "Règle métier", quote: "La purge a lieu chaque nuit." }],
  });
  const card = (await a.state()).proposals[0];
  await a.post("/api/review", { ...card, outcome: "wiki", maturity: "Décidé", scope: "Inclus" });
  await a.sync();
  assert.deepEqual(a.files(), []);
  const b = await setup(t, "Bruno");
  pull(a, b);
  await b.sync();
  const notes = await b.source("Notes");
  assert.deepEqual([notes.received, notes.sharing], ["quote", "local"]);
  assert.equal((await b.read(notes.id)).transcript, "La purge a lieu chaque nuit.");
  await b.post("/api/sources/sharing", { source: notes.id, sharing: "full" }, 400);
  assert.equal(await b.sync(), 0);
  assert.deepEqual(b.files(), []);

  // A la partage : B la reçoit sous le même id.
  await a.post("/api/sources/sharing", { source: notes.id, sharing: "full" });
  await a.sync();
  assert.deepEqual(a.files(), ["README.md", "notes.md"]);
  pull(a, b);
  await b.sync();
  assert.deepEqual([(await b.source("Notes")).received, (await b.source("Notes")).sharing], ["full", "full"]);
  assert.equal(await b.sync(), 0);

  // Fichier retiré du dépôt (à la main, changement de branche) : locale partout ; revenu, partagée.
  const kept = a.file("notes.md");
  rmSync(join(a.sdir, "notes.md"));
  await a.sync();
  assert.equal((await a.source("Notes")).sharing, "local");
  assert.equal(await a.sync(), 0);
  writeFileSync(join(a.sdir, "notes.md"), kept);
  await a.sync();
  assert.equal((await a.source("Notes")).sharing, "full");
  assert.equal(await a.sync(), 0);
});

test("dépôt depuis l'interface : partage choisi, ou selon le dépôt ; reporté sur un PDF", async (t) => {
  const a = await setup(t, "Alice");
  await a.post("/api/sources/upload", { title: "Mail", text: "Texte du mail.", propose: false });
  await a.post("/api/sources/upload", { title: "Réunion", text: "Texte de la réunion.", propose: true });
  await a.post("/api/sources/upload", { title: "Secret", text: "Texte secret.", propose: false, sharing: "local" });
  await a.post("/api/sources/upload", { title: "Faux", text: "x", sharing: "public" }, 400);
  assert.deepEqual(
    await Promise.all(["Mail", "Réunion", "Secret"].map(async (x) => (await a.source(x)).sharing)),
    ["full", "excerpts", "local"],
  );
  const { job } = await a.post("/api/sources/upload", { title: "Scan", pdf: "JVBERi0xLjQK", propose: false, sharing: "excerpts" });
  assert.equal((await a.state()).source_jobs.find((j) => j.id === job).sharing, "excerpts");
  // Extraits sans carte : le fichier n'a que ses propriétés.
  await a.sync();
  const reunion = parseSource(a.file("reunion.md"));
  assert.deepEqual([reunion.sharing, reunion.text], ["excerpts", ""]);
  assert.ok(!a.files().includes("secret.md"));
  // Réponse à une question et source du jour d'une fiche créée dans le wiki :
  // locales, leur texte est déjà dans le dépôt.
  const { id } = await a.post("/api/questions/open", { title: "Quel délai ?", asked_to: "" });
  await a.post("/api/questions/answer", { id, rev: 1, answer: "Sept jours." });
  await a.post("/api/wiki/create", { title: "Purge", body: "Purge nocturne.", category: "Glossaire" });
  const sources = (await a.state()).sources;
  assert.deepEqual(
    sources.filter((s) => s.answer || /^Arbitrage/.test(s.title)).map((s) => s.sharing),
    ["local", "local"],
  );
});
