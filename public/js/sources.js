// Sources : documents déposés, travaux de transcription et d'analyse, lecture des fichiers.
import { onAct, onAction } from "./actions.js";
import { agentButton, agentNote, runnerOnline, waitLabel } from "./agents.js";
import { $, cardState, count, h, hero, icon, opts, rich, statuses, withValue } from "./base.js";
import { api, isNew, load, main, newBadge, runState, toast } from "./core.js";
import { closeModal, modal, warn } from "./dialog.js";
import { findBox } from "./review.js";
import { defaultSharing, sharings, sharingsOf } from "/shared/model.js";
import { data, search, setBusy, view } from "./state.js";

// Sources : documents clés en tête, puis une section par catégorie.
// Sources déposées dans l'interface : transcription (PDF) et cartes proposées par le runner.
export function jobState(j) {
  if (j.done_at) return "done";
  return j.job ? runState(j.job) : "queued";
}
export const jobInFlight = (j) => ["queued", "running"].includes(jobState(j));
function jobTile(j) {
  const state = jobState(j);
  const label = {
    queued: waitLabel(),
    running: j.source ? "Analyse en cours" : j.file_type === "link" ? "Lecture du lien" : "Transcription en cours",
    failed: "Échec",
  }[state];
  return (
    '<div class="tile job-tile">' +
    icon(j.key_document ? "key" : "upload") +
    "<h3>" +
    h(j.title || j.url) +
    "</h3><p>" +
    [j.file_name || (j.title && j.url), new Date(j.requested).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }),
      j.source ? (j.propose ? "Cartes à proposer" : "") : j.file_type === "pdf" ? "PDF à transcrire" : "Page à lire"]
      .filter(Boolean)
      .map(h)
      .join(" · ") +
    '</p><span class="check-state ' +
    state +
    '">' +
    h(label) +
    "</span>" +
    (state === "failed" ? '<p class="agent-comment agent-off">' + h(j.job.error) + "</p>" : "") +
    '<div class="check-progress' +
    (state === "running" ? " on" : "") +
    '"></div>' +
    (state === "running"
      ? ""
      : '<div class="job-actions">' +
        (state === "failed"
          ? '<button class="button" data-act="source-job-retry" data-job="' + h(j.id) + '"' + agentButton() + ">" +
            icon("history") +
            "Relancer</button>"
          : "") +
        '<button class="button" data-act="source-job-remove" data-job="' +
        h(j.id) +
        '">' +
        icon("close") +
        "Retirer</button></div>") +
    "</div>"
  );
}
// Réponses données aux questions : des sources comme les autres (le runner en
// propose des cartes), masquées par défaut ; le choix est gardé sur cette machine.
let showAnswers = localStorage.getItem("arbitr.sources.answers") === "1";
export function sourcesView() {
  const answerIds = new Set(data.sources.filter((x) => x.answer).map((x) => x.id));
  const jobs = data.source_jobs.filter((j) => j.done_at === null && (showAnswers || !answerIds.has(j.source)));
  const busySources = new Set(jobs.map((j) => j.source).filter(Boolean));
  const list = data.sources.filter(
    (x) =>
      !busySources.has(x.id) &&
      (showAnswers || !x.answer) &&
      (x.title + " " + x.kind).toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );
  const tile = (x) => {
    const cards = data.proposals.filter((p) => p.source === x.id),
      pending = cards.filter((p) => p.status === "pending").length;
    return (
      '<button class="tile" data-source="' +
      h(x.id) +
      '">' +
      icon(x.key_document ? "key" : "source") +
      (isNew(x.id) ? newBadge : "") +
      "<h3>" +
      h(x.title) +
      "</h3><p>" +
      new Date(x.created).toLocaleDateString("fr-FR") +
      " · " +
      cards.length +
      " carte" +
      (cards.length > 1 ? "s" : "") +
      (pending ? " · " + pending + " à trancher" : "") +
      (sharingNote(x) ? " · " + h(sharingNote(x)) : "") +
      "</p>" +
      (x.kind && x.key_document ? '<span class="chips"><span class="chip">' + h(x.kind) + "</span></span>" : "") +
      "</button>"
    );
  };
  const keys = list.filter((x) => x.key_document),
    answers = list.filter((x) => x.answer && !x.key_document),
    others = list.filter((x) => !x.key_document && !x.answer);
  const kinds = [...new Set([...data.settings.sourceKinds, ...others.map((x) => x.kind).filter(Boolean)])];
  const section = (title, items, symbol) =>
    items.length
      ? '<h2 class="section-title with-icon">' +
        (symbol ? icon(symbol) : "") +
        h(title) +
        ' <span class="count">' +
        items.length +
        '</span></h2><div class="cards">' +
        items.map(tile).join("") +
        "</div>"
      : "";
  $("#main").innerHTML =
    hero(
      "Sources",
      count(data.sources.length - answerIds.size, "source", "sources") +
        (keys.length ? " · " + keys.length + " document" + (keys.length > 1 ? "s" : "") + " clé" + (keys.length > 1 ? "s" : "") : ""),
    ) +
    '<div class="toolbar"><div class="actions">' +
    findBox("Rechercher une source") +
    (answerIds.size
      ? '<button class="quick-filter" aria-pressed="' +
        showAnswers +
        '" data-act="source-answers">Réponses aux questions <span class="count">' +
        answerIds.size +
        "</span></button>"
      : "") +
    '</div><button class="primary" data-act="source-add">' +
    icon("upload") +
    "Ajouter une source</button></div>" +
    (jobs.length
      ? '<h2 class="section-title with-icon">' +
        icon("spark") +
        'En cours <span class="count">' +
        jobs.length +
        '</span></h2><div class="cards">' +
        jobs.map(jobTile).join("") +
        "</div>"
      : "") +
    (list.length
      ? section("Documents clés", keys, "key") +
        kinds.map((k) => section(k, others.filter((x) => x.kind === k))).join("") +
        section("Sans catégorie", others.filter((x) => !x.kind)) +
        section("Réponses aux questions", answers, "question")
      : jobs.length
        ? ""
        : '<p class="empty">Aucune source.</p>');
}
// Partage dans le dépôt, sur une tuile : rien pour un texte entier déposé ici.
function sharingNote(x) {
  if (x.received === "quote") return "citation seule";
  if (x.received) return (x.sharing === "local" ? "retirée du dépôt" : "reçue") + (x.author ? " de " + x.author : "");
  return x.sharing === "full" ? "" : sharings[x.sharing].toLocaleLowerCase("fr");
}
// Partage au dépôt : il suit « Document clé » et « Proposer des cartes » tant
// qu'il n'est pas choisi.
function followSharing() {
  const select = $("#source-sharing");
  if (!select || select.dataset.chosen) return;
  select.value = defaultSharing({ key_document: $("#source-key").checked, propose: $("#source-propose").checked });
}
const sharingSelect = (id, values, value, extra = "") =>
  '<label class="field"><span>Partage dans le dépôt</span><select id="' +
  id +
  '"' +
  extra +
  ">" +
  values.map((k) => '<option value="' + k + '"' + (k === value ? " selected" : "") + ">" + h(sharings[k]) + "</option>").join("") +
  "</select></label>";
// Dépôt d'une source : fichier (texte, sous-titres, .docx, PDF) ou texte collé.
const textFormats = ["txt", "md", "markdown", "vtt", "srt", "csv", "json", "xml", "html", "htm", "eml"];
function sourceAddModal(file) {
  modal(
    "Ajouter une source",
    '<label class="dropzone" id="source-drop"><input type="file" id="source-file" accept=".' +
      [...textFormats, "docx", "pdf"].join(",.") +
      '">' +
      icon("upload") +
      '<span id="source-file-name">Texte, Markdown, sous-titres, Word (.docx), PDF</span></label>' +
      '<label class="field"><span>Ou texte</span><textarea id="source-text" rows="4"></textarea></label>' +
      '<label class="field"><span>Lien</span><input id="source-url" class="full" type="url"></label>' +
      '<label class="field"><span>Titre</span><input id="source-title" class="full" maxlength="250"></label>' +
      '<label class="field"><span>Catégorie</span><select id="source-new-kind"><option value="">Sans catégorie</option>' +
      opts(data.settings.sourceKinds, "") +
      "</select></label>" +
      '<div class="source-options"><label><input type="checkbox" id="source-propose" checked> Proposer des cartes</label>' +
      '<label><input type="checkbox" id="source-key"> Document clé</label></div>' +
      sharingSelect("source-sharing", Object.keys(sharings), defaultSharing({ key_document: false, propose: true })) +
      (agentNote() || (!runnerOnline() ? '<p class="meta">Aucun runner connecté</p>' : "")) +
      '<div class="actions"><button class="primary" data-act="source-upload">' +
      icon("upload") +
      "Ajouter</button></div>",
  );
  if (file) pickSourceFile(file);
}
function pickSourceFile(file) {
  const input = $("#source-file");
  if (input.files[0] !== file) {
    const list = new DataTransfer();
    list.items.add(file);
    input.files = list.files;
  }
  $("#source-file-name").textContent = file.name;
  $("#source-drop").classList.add("picked");
  const title = $("#source-title");
  if (!title.value.trim() || title.dataset.auto) {
    title.value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    title.dataset.auto = "1";
  }
}
async function readSource(file) {
  const ext = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
  if (ext === "pdf") return { pdf: await base64(file) };
  if (ext === "docx") return { text: await docxText(file) };
  if (textFormats.includes(ext) || file.type.startsWith("text/")) return { text: await file.text() };
  throw Error("Format non pris en charge : " + (ext ? "." + ext : file.name) + " (texte, Markdown, sous-titres, .docx ou PDF).");
}
async function base64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
// .docx : archive zip dont le texte est dans word/document.xml.
async function docxText(file) {
  const buffer = await file.arrayBuffer(),
    bytes = new Uint8Array(buffer),
    v = new DataView(buffer);
  const broken = () => Error("Fichier .docx illisible : " + file.name);
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw broken();
  let at = v.getUint32(end + 16, true);
  for (let i = 0, count = v.getUint16(end + 10, true); i < count; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) break;
    const method = v.getUint16(at + 10, true),
      size = v.getUint32(at + 20, true),
      nameLength = v.getUint16(at + 28, true),
      local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (name !== "word/document.xml") continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    let xml = bytes.subarray(start, start + size);
    if (method === 8)
      xml = new Uint8Array(
        await new Response(new Blob([xml]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(),
      );
    else if (method !== 0) throw broken();
    return wordText(new TextDecoder().decode(xml));
  }
  throw broken();
}
function wordText(xml) {
  const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const lines = [];
  for (const p of doc.getElementsByTagNameNS(w, "p")) {
    let line = "";
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.nodeType !== 1 || c.localName === "Fallback") continue;
        if (c.namespaceURI === w && c.localName === "p") continue;
        if (c.namespaceURI === w && c.localName === "t") line += c.textContent;
        else if (c.namespaceURI === w && c.localName === "tab") line += "\t";
        else if (c.namespaceURI === w && (c.localName === "br" || c.localName === "cr")) line += "\n";
        else walk(c);
      }
    };
    walk(p);
    lines.push(line);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
async function sourceModal(id) {
  const s = await api(
    "/api/source?id=" + encodeURIComponent(id),
  );
  const cards = data.proposals.filter((x) => x.source === id);
  const partial = s.received === "excerpts" || s.received === "quote";
  const day = (iso) => new Date(iso).toLocaleDateString("fr-FR");
  const facts = [
    s.received !== "quote" && "Déposée le " + day(s.created) + (s.author ? " par " + s.author : ""),
    s.analyzed_at && "Cartes proposées le " + day(s.analyzed_at),
    s.received === "quote"
      ? "Citation d'une fiche ou d'une question seulement"
      : s.received
        ? (s.received === "excerpts" ? "Extraits" : "Texte entier") + " reçus du dépôt"
        : s.sharing === "excerpts" && (s.excerpts || "Aucun") + " passage" + (s.excerpts > 1 ? "s" : "") + " dans le dépôt",
  ].filter(Boolean);
  const choices = sharingsOf(s);
  modal(
    h(s.title),
    '<div class="source-page"><div class="source-side"><div class="source-actions"><button class="' +
      (s.key_document ? "primary" : "outline") +
      '" aria-pressed="' +
      !!s.key_document +
      '" data-key-document="' +
      (s.key_document ? "1" : "0") +
      '" data-key-source="' +
      h(s.id) +
      '">' +
      icon("key") +
      "Document clé</button>" +
      (data.source_jobs.some((j) => j.source === s.id && j.done_at === null)
        ? '<span class="check-state running">Analyse en cours</span>'
        : partial
          ? ""
          : '<button class="outline" data-act="source-analyze" data-source-id="' +
          h(s.id) +
          '"' +
          agentButton() +
          ">" +
          icon("spark") +
          "Proposer des cartes</button>") +
      '<select id="source-kind" data-kind-source="' +
      h(s.id) +
      '" aria-label="Catégorie de la source"><option value="">Sans catégorie</option>' +
      opts(withValue(data.settings.sourceKinds, s.kind), s.kind) +
      "</select>" +
      (choices.length ? sharingSelect("source-shared", choices, s.sharing, ' data-sharing-source="' + h(s.id) + '"') : "") +
      '<p class="meta">' +
      facts.map(h).join("<br>") +
      "</p>" +
      (s.url
        ? '<a href="' +
          h(s.url) +
          '" target="_blank" rel="noopener noreferrer">Ouvrir la source originale</a>'
        : "") +
      "</div>" +
      (cards.length
        ? '<h3 class="section-title">Propositions <span class="count">' +
          cards.length +
          "</span></h3>" +
          cards
            .map(
              (x) =>
                '<button class="project-row" data-jump="' +
                x.id +
                '">' +
                h(x.title) +
                '<span class="meta">' +
                statuses[cardState(x)] +
                "</span></button>",
            )
            .join("")
        : "") +
      '</div><article class="source-main"><div class="label">' +
      (partial ? (s.received === "quote" ? "Citation" : "Extraits") : s.key_document ? "Document" : "Transcription") +
      "</div>" +
      rich(s.transcript, "source-text") +
      "</article></div>",
    { full: true },
  );
}
document.addEventListener("change", async (e) => {
  if (e.target.id === "source-file" && e.target.files[0]) pickSourceFile(e.target.files[0]);
  if (e.target.id === "source-title") delete e.target.dataset.auto;
  if (e.target.id === "source-key" || e.target.id === "source-propose") followSharing();
  if (e.target.id === "source-sharing") e.target.dataset.chosen = "1";
  if (e.target.id === "source-shared") {
    const id = e.target.dataset.sharingSource;
    try {
      setBusy(true);
      await api("/api/sources/sharing", { source: id, sharing: e.target.value });
      await load();
      await sourceModal(id);
      toast("Partage : " + sharings[e.target.value].toLocaleLowerCase("fr") + ".");
    } catch (err) {
      await sourceModal(id);
      warn(err);
    } finally {
      setBusy(false);
    }
  }
});
// Un fichier déposé sur la vue Sources ou sur la zone de dépôt ouvre l'ajout.
const droppable = (e) =>
  e.dataTransfer?.types.includes("Files") &&
  ($("#dialog").open ? e.target.closest?.("#source-drop") : view === "sources");
document.addEventListener("dragover", (e) => {
  if (!droppable(e)) return;
  e.preventDefault();
  (e.target.closest("#source-drop") || $("#main")).classList.add("file-over");
});
document.addEventListener("dragleave", (e) => {
  e.target.closest?.(".file-over")?.classList.remove("file-over");
});
document.addEventListener("drop", (e) => {
  if (!droppable(e)) return;
  e.preventDefault();
  document.querySelectorAll(".file-over").forEach((x) => x.classList.remove("file-over"));
  const file = e.dataTransfer.files[0];
  if (!file) return;
  if ($("#dialog").open) pickSourceFile(file);
  else sourceAddModal(file);
});
// Actions des boutons.
onAction({
  keyDocument: async (d) => {
    setBusy(true);
    const on = d.keyDocument !== "1";
    await api("/api/sources/key", { source: d.keySource, key_document: on });
    await load();
    await sourceModal(d.keySource);
    toast(on ? "Document clé." : "Document clé retiré.");
  },
  source: async (d) => {
    await sourceModal(d.source);
  },
});
onAct({
  "source-answers": async () => {
    showAnswers = !showAnswers;
    localStorage.setItem("arbitr.sources.answers", showAnswers ? "1" : "0");
    main();
  },
});
onAct({
  "source-add": async () => {
    sourceAddModal();
  },
  "source-upload": async (d, t) => {
    setBusy(true);
    t.disabled = true;
    const file = $("#source-file").files[0],
      pasted = $("#source-text").value,
      url = $("#source-url").value.trim();
    if (!file && !pasted.trim() && !url) throw Error("Fichier, texte ou lien manquant.");
    const title = $("#source-title").value.trim();
    if (!title && (file || pasted.trim())) throw Error("Titre manquant.");
    const content = file ? await readSource(file) : pasted.trim() ? { text: pasted } : {};
    if (content.text !== undefined && !content.text.trim()) throw Error("Aucun texte dans « " + (file?.name || "le texte collé") + " ».");
    const r = await api("/api/sources/upload", {
      title,
      kind: $("#source-new-kind").value,
      key_document: $("#source-key").checked,
      propose: $("#source-propose").checked,
      sharing: $("#source-sharing").value,
      file_name: file?.name || "",
      url,
      ...content,
    });
    closeModal();
    await load();
    const found = r.answers ? " · " + r.answers + " réponse" + (r.answers > 1 ? "s trouvées" : " trouvée") : "";
    toast(r.job ? "Source ajoutée" + found + " · " + waitLabel().toLocaleLowerCase("fr") : "Source ajoutée" + found + ".");
  },
  "source-analyze": async (d) => {
    setBusy(true);
    await api("/api/sources/analyze", { source: d.sourceId });
    closeModal();
    await load();
    toast("Analyse demandée.");
  },
  "source-job-retry": async (d) => {
    setBusy(true);
    await api("/api/sources/retry", { id: d.job });
    await load();
  },
  "source-job-remove": async (d, t) => {
    setBusy(true);
    await api("/api/sources/remove", { id: d.job });
    await load();
    toast("Dépôt retiré.");
  },
});
