import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { parseQuestion, syncWiki } from "../cli/wiki-files.mjs";

async function setup(t, name) {
  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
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
  await post("/api/settings", { stakeholders: ["Client", "DSI"] });
  const dir = join(root, "docs/arbitr");
  const qdir = join(dir, "questions");
  const state = async () => (await p.call("/api/state")).json();
  return {
    p,
    dir,
    qdir,
    post,
    state,
    question: async (title) => (await state()).questions.find((q) => q.title === title),
    files: () => (existsSync(qdir) ? readdirSync(qdir).sort() : []),
    read: (file) => readFileSync(join(qdir, file), "utf8"),
    sync: () => syncWiki(p, (...m) => console.log("[sync]", ...m)),
  };
}

test("questions partagées par git : un fichier par question, index, réponse, numéros, retouche, suppression", async (t) => {
  const a = await setup(t, "Alice");
  // Une fiche en réflexion, et une question qui la débloquera.
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Le délai de relance reste à fixer." },
    points: [{ title: "Relances", body: "Des relances automatiques.", category: "Règle métier", quote: "Le délai de relance reste à fixer." }],
  });
  const [card] = (await a.state()).proposals;
  await a.post("/api/review", { ...card, outcome: "wiki", maturity: "Réflexion" });
  const entry = (await a.state()).entries[0].entry_id;
  const asked = "Quel délai avant la première relance ?";
  const { id } = await a.post("/api/questions/open", { title: asked, body: "Le devis ne le dit pas.", asked_to: "Client", priority: "P1", entry });
  await a.sync();
  assert.deepEqual(a.files(), ["README.md", "quel-delai-avant-la-premiere-relance.md"]);
  const file = a.read("quel-delai-avant-la-premiere-relance.md");
  assert.equal(
    file,
    [
      "---",
      "arbitr: " + id,
      "ref: Q-1",
      "revision: 1",
      'statut: "ouverte"',
      'destinataire: "Client"',
      'priorite: "P1"',
      'fiche: "' + entry + '"',
      'creee: "' + (await a.question(asked)).created + '"',
      "---",
      "",
      "# " + asked,
      "",
      "**Fiche concernée :** WIKI-1 · Relances",
      "",
      "Le devis ne le dit pas.",
      "",
    ].join("\n"),
  );
  assert.match(a.read("README.md"), /## Ouvertes\n\n### Pour : Client\n\n- Q-1 · \[Quel délai avant la première relance \?\]\(quel-delai-avant-la-premiere-relance\.md\) · fiche WIKI-1 · P1\n/);
  assert.match(readFileSync(join(a.dir, "README.md"), "utf8"), /Les questions du projet \(1 ouverte\) : \[questions\/README\.md\]\(questions\/README\.md\)/);
  assert.equal(await a.sync(), 0);

  // Un collègue récupère le dépôt : la question, sa fiche, et pour ses agents.
  const b = await setup(t, "Bruno");
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  let q = await b.question(asked);
  assert.deepEqual([q.id, q.ref, q.status, q.asked_to, q.priority, q.entry, q.body], [id, 1, "open", "Client", "P1", entry, "Le devis ne le dit pas."]);
  const [fiche] = await b.p.tool("read_wiki", {});
  assert.deepEqual(fiche.open_questions, [{ ref: "Q-1", question: asked, asked_to: "Client" }]);
  assert.equal(await b.sync(), 0);
  assert.equal(b.read("quel-delai-avant-la-premiere-relance.md"), file);

  // Alice obtient la réponse : la question close arrive chez Bruno, sans sa source.
  await a.post("/api/questions/answer", { id, rev: 1, answer: "Sept jours après l'échéance." });
  await a.sync();
  assert.match(a.read("quel-delai-avant-la-premiere-relance.md"), /revision: 2\nstatut: "répondue"[\s\S]*repondue: "[^"]+"\n---[\s\S]*\n## Réponse\n\nSept jours après l'échéance\.\n$/);
  assert.match(a.read("README.md"), /## Répondues\n\n- Q-1 · .* — répondue le \d\d\/\d\d\/\d{4}\n/);
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  q = await b.question(asked);
  assert.deepEqual([q.status, q.answer, q.rev, q.answer_source], ["answered", "Sept jours après l'échéance.", 2, null]);
  assert.equal((await b.p.tool("list_questions", {}))[0].answer, "Sept jours après l'échéance.");
  assert.equal(await b.sync(), 0);

  // Deux questions ouvertes en parallèle reçoivent Q-2 : après la fusion, la
  // plus petite par id le garde, l'autre devient Q-3, sur chaque poste.
  const fromA = await a.post("/api/questions/open", { title: "Qui reçoit les relances ?", asked_to: "DSI" });
  const fromB = await b.post("/api/questions/open", { title: "Faut-il relancer par SMS ?" });
  await a.sync();
  await b.sync();
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  cpSync(b.dir, a.dir, { recursive: true });
  await a.sync();
  const [keeps, moves] = [fromA.id, fromB.id].sort();
  for (const side of [a, b]) {
    const s = await side.state();
    assert.deepEqual(
      [keeps, moves].map((x) => s.questions.find((q) => q.id === x).ref),
      [2, 3],
    );
    assert.equal(await side.sync(), 0);
  }
  assert.deepEqual(a.files(), b.files());
  for (const f of a.files()) assert.equal(a.read(f), b.read(f));
  assert.match(a.read("README.md"), /### Destinataire à définir\n\n- Q-\d · \[Faut-il relancer par SMS \?\]/);

  // Retouche à la main : le fichier fait foi, sans arbitrage ni révision.
  const sms = "faut-il-relancer-par-sms.md";
  writeFileSync(join(b.qdir, sms), b.read(sms).replace("# Faut-il relancer par SMS ?\n", "# Faut-il relancer par SMS ?\n\nLe client l'a évoqué.\n"));
  await b.sync();
  q = await b.question("Faut-il relancer par SMS ?");
  assert.deepEqual([q.body, q.rev], ["Le client l'a évoqué.", 1]);
  assert.equal((await b.state()).proposals.filter((p) => p.status === "pending").length, 0);
  assert.equal(parseQuestion(b.read(sms)).body, "Le client l'a évoqué.");
  assert.equal(await b.sync(), 0);

  // Retirée du dépôt (changement de branche) : elle n'existe plus ici.
  rmSync(join(b.qdir, sms));
  await b.sync();
  assert.equal(await b.question("Faut-il relancer par SMS ?"), undefined);
  assert.doesNotMatch(b.read("README.md"), /SMS/);
});
