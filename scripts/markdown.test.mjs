import assert from "node:assert/strict";
import test from "node:test";
import { markdown, plainText } from "../shared/markdown.js";
import { leadOf, sections, synonymsOf, template, typeSections, withoutEmptySections } from "../shared/model.js";

test("markdown : paragraphes, retours à la ligne, gras, liens", () => {
  const html = markdown("**Définition** : ACD\nsuite\n\n**Notion** : https://app.notion.com/p/5f.");
  assert.equal(
    html,
    "<p><strong>Définition</strong> : ACD<br>suite</p>" +
      '<p><strong>Notion</strong> : <a href="https://app.notion.com/p/5f" target="_blank" rel="noopener noreferrer">https://app.notion.com/p/5f</a>.</p>',
  );
  assert.equal(
    markdown("[devis](https://x.io/?a=1&b=2) et `a*b*c`"),
    '<p><a href="https://x.io/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">devis</a> et <code>a*b*c</code></p>',
  );
  assert.equal(markdown("*important* mais snake_case_var et 2*3*4"), "<p><em>important</em> mais snake_case_var et 2*3*4</p>");
});

test("markdown : listes, titres, citations", () => {
  assert.equal(markdown("- un\n- deux\n  suite\n\n1. a\n2. b"), "<ul><li>un</li><li>deux<br>suite</li></ul><ol><li>a</li><li>b</li></ol>");
  assert.equal(markdown("3. c\n4. d"), '<ol start="3"><li>c</li><li>d</li></ol>');
  assert.equal(markdown("# Titre\n## Sous-titre", 4), "<h4>Titre</h4><h5>Sous-titre</h5>");
  assert.equal(markdown("a\n---\n- b\n* * *"), "<p>a</p><hr><ul><li>b</li></ul><hr>");
  assert.equal(markdown("> cité\n> encore\n\nfin"), "<blockquote><p>cité<br>encore</p></blockquote><p>fin</p>");
});

test("markdown : aucun HTML ni lien hors http(s)", () => {
  assert.equal(markdown('<img src=x onerror="alert(1)">'), "<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>");
  assert.equal(markdown("[clic](javascript:alert(1))"), "<p>[clic](javascript:alert(1))</p>");
  assert.equal(
    markdown('https://x.io/"onmouseover="a'),
    '<p><a href="https://x.io/&quot;onmouseover=&quot;a" target="_blank" rel="noopener noreferrer">https://x.io/&quot;onmouseover=&quot;a</a></p>',
  );
  assert.equal(markdown("a\u0000 0\u0000 b"), "<p>a 0 b</p>");
});

test("texte sans marques pour les aperçus", () => {
  assert.equal(plainText("**Définition** : [ACD](https://x.io)\n- un\n- `deux`"), "Définition : ACD un deux");
});

test("markdown : références @WIKI-<n> et @Q-<n>", () => {
  const known = { "WIKI-3": "fiche 3", "Q-12": "question 12" };
  const ref = (id) => (known[id] ? "<b>" + known[id] + "</b>" : null);
  // Connue : lien, minuscules acceptées ; inconnue, collée à un mot ou sans résolveur : texte.
  assert.equal(
    markdown("Voir @WIKI-3, @q-12 et @WIKI-99.\n\n- moi@WIKI-3", 3, ref),
    "<p>Voir <b>fiche 3</b>, <b>question 12</b> et @WIKI-99.</p><ul><li>moi@WIKI-3</li></ul>",
  );
  assert.equal(markdown("> **@WIKI-3**", 3, ref), "<blockquote><p><strong><b>fiche 3</b></strong></p></blockquote>");
  assert.equal(markdown("@WIKI-3 dans `@WIKI-3`"), "<p>@WIKI-3 dans <code>@WIKI-3</code></p>");
  assert.equal(plainText("Voir @WIKI-3"), "Voir @WIKI-3");
});

test("markdown : références par nom @[Terme]", () => {
  const ref = (key) => (key === "[SDA]" ? "<b>SDA</b>" : null);
  // Connue : lien ; inconnue ou sans résolveur : le nom seul, échappé ; dans du code : tel quel.
  assert.equal(
    markdown("Le @[SDA] et @[Numéro <vert>], pas moi@[SDA] ni `@[SDA]`.", 3, ref),
    "<p>Le <b>SDA</b> et Numéro &lt;vert&gt;, pas moi@[SDA] ni <code>@[SDA]</code>.</p>",
  );
  assert.equal(markdown("Le @[SDA]"), "<p>Le SDA</p>");
  assert.equal(plainText("Voir @[Origine d'un lead]."), "Voir Origine d'un lead.");
});

test("gabarit d'un type : énoncé, sections, synonymes", () => {
  const body = "Le numéro présenté.\n\n## Synonymes\n\nSDA ; numéro de présentation, DID.\n\n## Contexte d'usage\n\nTéléphonie.";
  const s = sections(body);
  assert.equal(s.lead, "Le numéro présenté.");
  assert.deepEqual(s.parts.map((p) => p.title), ["Synonymes", "Contexte d'usage"]);
  assert.deepEqual(synonymsOf(body), ["SDA", "numéro de présentation", "DID"]);
  assert.equal(leadOf(body), "Le numéro présenté.");
  assert.equal(leadOf("Sans section."), "Sans section.");
  // Gabarit vide : retiré en entier ; sections remplies gardées, vides retirées.
  const tpl = template("Règle métier");
  assert.deepEqual(sections(tpl).parts.map((p) => p.title), [...typeSections["Règle métier"], "Sources", "Voir aussi"]);
  assert.equal(withoutEmptySections(tpl), "");
  assert.equal(
    withoutEmptySections("Énoncé.\n\n## Contexte\n\nEn émission.\n\n## Exceptions\n\n## Sources\n"),
    "Énoncé.\n\n## Contexte\n\nEn émission.",
  );
  assert.equal(withoutEmptySections(" Texte libre. "), "Texte libre.");
});
