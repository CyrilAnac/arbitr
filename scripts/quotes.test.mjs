import test from "node:test";
import assert from "node:assert/strict";
import { parse, parseQuestion, render, renderQuestion } from "../cli/wiki-files.mjs";

test("fichiers du dépôt : une citation dans le contenu ne coupe ni la fiche ni la question", () => {
  const body = "Intro.\n\n> ⚠️ Une branche n'est pas tranchée.\n\nSuite du contenu.";
  const e = {
    id: "x",
    revision: 1,
    title: "Appel entrant",
    body,
    category: "Règle métier",
    maturity: "Décidé",
    priority: "",
    stakeholders: "[]",
    source: { title: "Atelier", url: "", quote: "Ligne 1\nLigne 2" },
  };
  // Citation de la source : le dernier bloc « > », après le contenu.
  let back = parse(render(e));
  assert.deepEqual([back.body, back.quote], [body, "Ligne 1\nLigne 2"]);
  // Sans citation de la source, le contenu peut finir par une citation.
  const ending = "Fin :\n\n> cité";
  back = parse(render({ ...e, body: ending, source: { title: "Atelier", url: "", quote: "" } }));
  assert.deepEqual([back.body, back.quote], [ending, ""]);
  const q = { id: "q", ref: 1, revision: 1, status: "open", title: "Délai ?", body, quote: "Extrait", source_title: "Atelier", created: "2026-12-17" };
  const parsed = parseQuestion(renderQuestion(q));
  assert.deepEqual([parsed.body, parsed.quote], [body, "Extrait"]);
});
