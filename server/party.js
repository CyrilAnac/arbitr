// Document pour une partie prenante : ses questions ouvertes et les fiches en
// réflexion qui la concernent, ou celles qu'on a choisies, à lui envoyer.
// - html : à coller dans un mail ou un document partagé (« Copier ») ;
// - page : fichier autonome avec un champ de réponse sous chaque point, qui
//   produit le fichier des réponses (server/answer-file.js) à nous renvoyer ;
// - markdown : texte brut, et document des agents (party_document).
// Les identifiants (Q-<n>, WIKI-<n>) rattachent la réponse, déposée comme une
// source, aux bons points.
import { partyItems, questionRef, wikiRef } from "../shared/model.js";
import { answersHeading } from "./answer-file.js";
import { now, requireThat, rows, str } from "./core.js";
import { bookQuery } from "./fiches.js";
import { questionRows } from "./questions.js";
import { settings } from "./settings.js";

const escape = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Texte libre en paragraphes : ligne vide entre deux paragraphes, retour à la ligne gardé.
const paragraphs = (text) =>
  String(text ?? "")
    .trim()
    .split(/\n\s*\n/)
    .filter((x) => x.trim())
    .map((x) => "<p>" + escape(x.trim()).replace(/\n/g, "<br>") + "</p>")
    .join("");
const slug = (v) =>
  String(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "document";
const named = (ref, title) => (ref ? ref + " · " : "") + title;
const oneLine = (v) => String(v).replace(/\s+/g, " ").trim();

const style = `body{font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2328;max-width:46rem;margin:2.5rem auto;padding:0 1.5rem}
h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.25rem;margin:2.5rem 0 1rem;padding-bottom:.3rem;border-bottom:1px solid #d0d7de}
h3{font-size:1.1rem;margin:2rem 0 .4rem}h4{font-size:1rem;margin:1.4rem 0 .3rem}
.meta{color:#59636e;margin:.2rem 0 .8rem}.answer{border-left:3px solid #d0d7de;padding-left:.8rem;min-height:2.6rem}
section{break-inside:avoid}@media print{body{margin:0;max-width:none}}`;
// Page à remplir : barre des réponses, champs qui s'agrandissent ; à
// l'impression, le texte saisi à la place des champs.
const formStyle = `.bar{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;justify-content:flex-end;
background:#fff;border-bottom:1px solid #d0d7de;padding:.7rem 0;margin-bottom:1.5rem}.bar span{margin-right:auto;color:#59636e}
.bar button{font:inherit;padding:.45rem .9rem;border:1px solid #1f2328;background:#fff;border-radius:6px;cursor:pointer}
.bar button.main{background:#1f2328;color:#fff}.bar button:disabled{opacity:.4;cursor:default}
.answer{border-left:0;padding-left:0}.answer label{display:block;font-weight:650;margin-bottom:.3rem}
.answer textarea{box-sizing:border-box;width:100%;min-height:4.5rem;font:inherit;padding:.5rem .6rem;border:1px solid #d0d7de;border-radius:6px;resize:vertical}
.answer textarea:focus{outline:2px solid #0969da;border-color:transparent}.printed{display:none;white-space:pre-wrap}
.note{background:#fff8c5;border:1px solid #d4a72c66;padding:.6rem .8rem;border-radius:6px}
@media print{.bar,.answer textarea{display:none}.printed{display:block;min-height:3rem;border-left:3px solid #d0d7de;padding-left:.8rem}}`;
const formScript = `(() => {
  const body = document.body, key = "arbitr:" + body.dataset.key;
  const fields = [...document.querySelectorAll("textarea[data-ref]")];
  const bar = document.querySelector(".bar"), status = document.getElementById("answered");
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
  const filled = () => fields.filter((t) => t.value.trim());
  const text = () => body.dataset.heading + "\\n\\n" +
    filled().map((t) => "## " + t.dataset.ref + " · " + t.dataset.title + "\\n\\n" + t.value.trim()).join("\\n\\n") + "\\n";
  const fit = (t) => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; t.nextElementSibling.textContent = t.value; };
  function refresh() {
    const n = filled().length;
    status.textContent = n + " réponse" + (n > 1 ? "s" : "") + " sur " + fields.length;
    bar.querySelectorAll("button").forEach((b) => (b.disabled = !n));
  }
  for (const t of fields) {
    if (saved[t.dataset.ref]) t.value = saved[t.dataset.ref];
    fit(t);
    t.addEventListener("input", () => {
      fit(t);
      refresh();
      try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(filled().map((x) => [x.dataset.ref, x.value])))); } catch {}
    });
  }
  bar.hidden = false;
  refresh();
  document.getElementById("save-answers").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text()], { type: "text/plain;charset=utf-8" }));
    a.download = body.dataset.file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  document.getElementById("copy-answers").addEventListener("click", async (e) => {
    const value = text(), button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = Object.assign(document.createElement("textarea"), { value });
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    button.textContent = "Réponses copiées";
    setTimeout(() => (button.textContent = "Copier mes réponses"), 2000);
  });
})();`;

// Points choisis (identifiants Q-<n> et WIKI-<n>), parmi ceux de la partie
// prenante ; absent : tous. Une question choisie emporte sa fiche, en contexte.
function chosen({ fiches, questions }, items, party) {
  if (items === undefined) return { fiches, questions };
  requireThat(
    Array.isArray(items) && items.length <= 1000 && items.every((x) => typeof x === "string"),
    "items : liste d'identifiants Q-<n> ou WIKI-<n> attendue.",
  );
  const want = new Set(items.map((x) => x.trim().toUpperCase()).filter(Boolean));
  requireThat(want.size, "Aucun point choisi.");
  const known = new Set([...questions.map((q) => questionRef(q.ref)), ...fiches.map((e) => wikiRef(e.ref))]);
  const unknown = [...want].filter((x) => !known.has(x));
  requireThat(
    !unknown.length,
    "Points inconnus, ou qui n'attendent pas de décision de " + party + " : " + unknown.slice(0, 20).join(", ") + ".",
  );
  const asked = questions.filter((q) => want.has(questionRef(q.ref)));
  return {
    questions: asked,
    fiches: fiches.filter((e) => want.has(wikiRef(e.ref)) || asked.some((q) => q.entry === e.entry_id)),
  };
}

// Document de la partie prenante : b.party, b.items (facultatif).
export async function partyDocument(db, b, env) {
  const party = str(b.party, "partie prenante", 250);
  const [entries, all] = await Promise.all([rows(db, bookQuery), questionRows(db)]);
  const { fiches, questions: asked } = chosen(
    partyItems({ entries, questions: all, priorities: settings(env).priorities }, party),
    b.items,
    party,
  );
  const byId = new Map(entries.map((e) => [e.entry_id, e]));
  const listed = new Set(fiches.map((e) => e.entry_id));
  const under = (e) => asked.filter((q) => q.entry === e.entry_id);
  const others = asked.filter((q) => !listed.has(q.entry));
  const name = env.PROJECT?.name || "";
  const time = new Date(now());
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(time);
  const title = "Points à trancher – " + name;
  const base = [slug(name), slug(party), time.toISOString().slice(0, 10)].join("-");
  const counts = [
    fiches.length && fiches.length + (fiches.length > 1 ? " pistes en réflexion" : " piste en réflexion"),
    asked.length && asked.length + (asked.length > 1 ? " questions" : " question"),
  ].filter(Boolean);
  const refs = [fiches[0] && wikiRef(fiches[0].ref), asked[0] && questionRef(asked[0].ref)].filter(Boolean).join(", ");
  const intro = counts.length
    ? counts.join(" et ") + ". Vous pouvez répondre sous chaque point, ou en citant son identifiant (" + refs + ")."
    : "Aucun point en attente.";
  const formIntro =
    counts.join(" et ") +
    ". Répondez dans les champs sous chaque point : vos réponses restent dans ce navigateur. « Enregistrer mes réponses » en fait un fichier, à nous renvoyer.";
  // Une fiche qui n'est pas dans le document (décidée, autre partie prenante) :
  // rappelée en contexte de la question.
  const about = (q) => {
    const e = !listed.has(q.entry) && q.entry && byId.get(q.entry);
    return e ? named(wikiRef(e.ref), e.title) : "";
  };

  // Le document en Markdown, en HTML à coller (html) et en page à remplir (page).
  const md = [];
  const html = [];
  const page = [];
  const both = (part, field) => {
    html.push(part + (field ? '<p class="answer"><strong>' + escape(field.label) + "</strong> </p>" : ""));
    page.push(
      part +
        (field
          ? '<div class="answer"><label for="r-' + field.ref + '">' + escape(field.label) + '</label><textarea id="r-' + field.ref +
            '" data-ref="' + field.ref + '" data-title="' + escape(oneLine(field.title)) + '" rows="3"></textarea><div class="printed"></div></div>'
          : ""),
    );
  };
  md.push("# " + title, "", "Pour : " + party + " · " + date, "", intro);
  const head = "<h1>" + escape(title) + '</h1><p class="meta">Pour : ' + escape(party) + " · " + escape(date) + "</p>";
  html.push(head, "<p>" + escape(intro) + "</p>");
  page.push(
    head,
    counts.length
      ? "<p>" + escape(formIntro) + '</p><noscript><p class="note">Pour répondre dans ce document, ouvrez-le dans un navigateur. Sinon, répondez par mail en citant les identifiants (' +
          escape(refs) + ").</p></noscript>"
      : "<p>" + escape(intro) + "</p>",
  );
  const question = (q, level) => {
    const ref = questionRef(q.ref),
      heading = named(ref, q.title),
      context = about(q);
    md.push("", "#".repeat(level) + " " + heading, "");
    if (q.body) md.push(q.body.trim(), "");
    if (context) md.push("À propos de : " + context, "");
    md.push("**Réponse :**", "");
    both(
      "<section><h" + level + ">" + escape(heading) + "</h" + level + ">" + paragraphs(q.body) +
        (context ? '<p class="meta">À propos de : ' + escape(context) + "</p>" : ""),
      { ref, title: q.title, label: "Réponse :" },
    );
    html.push("</section>");
    page.push("</section>");
  };
  const section = (label) => {
    md.push("", "## " + label);
    html.push("<h2>" + escape(label) + "</h2>");
    page.push("<h2>" + escape(label) + "</h2>");
  };
  if (fiches.length) {
    section("Pistes en réflexion");
    for (const e of fiches) {
      const ref = wikiRef(e.ref),
        heading = named(ref, e.title),
        list = under(e);
      md.push("", "### " + heading, "", "_" + e.category + "_", "", e.body.trim());
      if (!list.length) md.push("", "**Votre avis :**", "");
      both(
        "<h3>" + escape(heading) + '</h3><p class="meta">' + escape(e.category) + "</p>" + paragraphs(e.body),
        !list.length && { ref, title: e.title, label: "Votre avis :" },
      );
      for (const q of list) question(q, 4);
    }
  }
  if (others.length) {
    section(fiches.length ? "Autres questions" : "Questions");
    for (const q of others) question(q, 3);
  }
  const document = (body, css, attrs = "") =>
    '<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(title + " – " + party) +
    "</title><style>" +
    css +
    "</style></head><body" +
    attrs +
    ">" +
    body +
    "</body></html>\n";
  return {
    party,
    title,
    questions: asked.length,
    fiches: fiches.length,
    items: [...fiches.map((e) => wikiRef(e.ref)), ...asked.map((q) => questionRef(q.ref))],
    file: base + ".html",
    markdown: md.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n",
    html: document(html.join(""), style),
    page: document(
      (counts.length
        ? '<div class="bar" hidden><span id="answered"></span><button type="button" id="copy-answers">Copier mes réponses</button>' +
          '<button type="button" class="main" id="save-answers">Enregistrer mes réponses</button></div>'
        : "") +
        page.join("") +
        (counts.length ? "<script>" + formScript + "</script>" : ""),
      style + formStyle,
      ' data-key="' + escape(base + ":" + time.toISOString()) + '" data-file="reponses-' + escape(base) + '.txt" data-heading="' +
        escape(answersHeading(party, title, date)) + '"',
    ),
  };
}

// Outil MCP des agents : le document en Markdown, à transmettre à l'utilisateur.
export const tools = [
  {
    name: "party_document",
    description:
      "Préparer le document à envoyer à une partie prenante (client, équipe…) : les questions ouvertes qui lui sont posées et les fiches en réflexion qui la concernent, ou seulement celles choisies (items), avec leurs identifiants (Q-<n>, WIKI-<n>) et un emplacement de réponse, en Markdown. Une question choisie emporte sa fiche. Sans le contexte interne (origine, priorité, hypothèses, commentaires). Sa réponse se dépose ensuite comme une source.",
    inputSchema: {
      type: "object",
      properties: {
        party: { type: "string", description: "La partie prenante destinataire." },
        items: {
          type: "array",
          items: { type: "string" },
          description: "Facultatif : identifiants Q-<n> et WIKI-<n> des points à envoyer, parmi ceux de la partie prenante. Absent : tous.",
        },
      },
      required: ["party"],
    },
    adapt(schema, env) {
      const set = settings(env);
      if (set.stakeholders.length) schema.properties.party.description += " Parties prenantes paramétrées : " + set.stakeholders.join(", ") + ".";
    },
    run: async (db, a, env) => {
      const { html, page, file, ...doc } = await partyDocument(db, a, env);
      return doc;
    },
  },
];
// Route GET de l'interface : /api/party?name=…&items=Q-1,WIKI-3
export const reads = {
  "/api/party": (db, url, env) =>
    partyDocument(
      db,
      { party: url.searchParams.get("name"), items: url.searchParams.has("items") ? url.searchParams.get("items").split(",") : undefined },
      env,
    ),
};
