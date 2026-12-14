import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testEnv } from "./test-env.mjs";
import { init } from "../cli/init.mjs";
import { openProject } from "../cli/project.mjs";
import { parseQuestion, renderQuestion, syncWiki } from "../cli/wiki-files.mjs";

test("tags des questions : normalisés, suggérés, modifiables dans tout état, rendus aux agents", async (t) => {
  const { call, tool, state } = testEnv(t);
  const schema = async (name) => (await call("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).result.tools.find((x) => x.name === name).inputSchema;
  // Limites d'open_questions déclarées dans le schéma (retour #2).
  const open = await schema("open_questions");
  assert.equal(open.properties.questions.maxItems, 100);
  assert.equal(open.properties.questions.items.properties.context.maxLength, 4000);
  assert.match(open.properties.questions.items.properties.tags.description, /Aucun tag pour l'instant/);

  await tool("open_questions", {
    questions: [{ question: "Quel délai de relance ?", context: "Le devis ne le dit pas.", tags: ["Relances", "#Paiement", "relances"] }],
  });
  const refused = await tool("open_questions", { questions: [{ question: "Autre ?", context: "x", tags: ["x".repeat(41)] }] }, true);
  let [q] = (await state()).questions;
  assert.deepEqual(JSON.parse(q.tags), ["relances", "paiement"]);
  // Tags des questions proposés aux agents, pour les cartes comme pour les questions.
  assert.match((await schema("open_questions")).properties.questions.items.properties.tags.description, /« paiement »/);
  assert.match((await schema("submit_proposals")).properties.points.items.properties.tags.description, /« relances »/);
  assert.deepEqual((await tool("list_questions"))[0].tags, ["relances", "paiement"]);

  // Modifiée sans tags : ils restent ; avec : remplacés.
  await call("/api/questions/update", { id: q.id, rev: q.rev, title: q.title, body: "Toujours rien." });
  q = (await state()).questions[0];
  assert.deepEqual(JSON.parse(q.tags), ["relances", "paiement"]);
  await call("/api/questions/update", { id: q.id, rev: q.rev, tags: ["relances"] });
  q = (await state()).questions[0];
  assert.deepEqual(JSON.parse(q.tags), ["relances"]);

  // Répondue, elle reçoit encore des tags ; une révision dépassée est refusée.
  await call("/api/questions/answer", { id: q.id, rev: q.rev, answer: "Sept jours." });
  q = (await state()).questions[0];
  await call("/api/questions/tags", { id: q.id, rev: q.rev - 1, tags: ["x"] }, 409);
  await call("/api/questions/tags", { id: q.id, rev: q.rev, tags: ["Relances", "Délais"] });
  q = (await state()).questions[0];
  assert.deepEqual([q.status, JSON.parse(q.tags)], ["answered", ["relances", "délais"]]);
  await call("/api/questions/tags", { id: q.id, rev: q.rev, tags: Array.from({ length: 11 }, (_, i) => "t" + i) }, 400);
  // Classée sans suite : ses tags ne sont plus suggérés.
  const { id } = await call("/api/questions/open", { title: "Couleur du bouton ?", tags: ["design"] });
  assert.match((await schema("open_questions")).properties.questions.items.properties.tags.description, /« design »/);
  const other = (await state()).questions.find((x) => x.id === id);
  await call("/api/questions/status", { id, rev: other.rev, status: "dropped" });
  assert.doesNotMatch((await schema("open_questions")).properties.questions.items.properties.tags.description, /design/);
  assert.ok(refused === undefined);
});

test("tags des questions dans le fichier : ligne seulement s'il y en a, retouche lue, synchronisation stable", async (t) => {
  const q = { id: "x", ref: 1, revision: 1, status: "open", title: "Délai ?", body: "", created: "2026-12-14", tags: '["relances"]' };
  assert.match(renderQuestion(q), /^tags: \["relances"\]$/m);
  assert.deepEqual(parseQuestion(renderQuestion(q)).tags, ["relances"]);
  assert.doesNotMatch(renderQuestion({ ...q, tags: "[]" }), /tags:/);
  assert.deepEqual(parseQuestion(renderQuestion({ ...q, tags: "[]" })).tags, []);

  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "essai" }));
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const state = async () => (await p.call("/api/state")).json();
  const sync = () => syncWiki(p, () => {});
  await p.call("/api/questions/open", { title: "Quel délai ?", tags: ["Relances"] });
  await sync();
  const qdir = join(root, "docs/arbitr/questions");
  const file = join(qdir, readdirSync(qdir).find((f) => f !== "README.md"));
  assert.match(readFileSync(file, "utf8"), /^tags: \["relances"\]$/m);
  assert.equal(await sync(), 0);
  // Retouche à la main (ou reçue par git) : le fichier fait foi.
  writeFileSync(
    file,
    readFileSync(file, "utf8")
      .replace(/^tags: .*$/m, "tags: Relances, Impayés")
      .replace(/^revision: 1$/m, "revision: 2"),
  );
  await sync();
  assert.deepEqual(JSON.parse((await state()).questions[0].tags), ["relances", "impayés"]);
  assert.equal(await sync(), 0);
  assert.match(readFileSync(file, "utf8"), /^tags: \["relances","impayés"\]$/m);
});
