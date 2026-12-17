// Markdown léger des textes libres (cartes, fiches, commentaires, questions,
// sources), commun à l'interface et au document d'une partie prenante.
// Paragraphes (ligne vide), retours à la ligne, titres, listes, citations, séparateurs,
// gras, italique, code, liens [texte](url) et adresses http(s) nues. Tout le
// reste est échappé : aucun HTML du texte ne passe.
// Références @WIKI-<n> et @Q-<n> : ref(identifiant) rend leur HTML, ou null
// pour les laisser en texte (identifiant inconnu, document sans liens).
// Référence par nom @[Terme] (terme du glossaire, titre d'une source) :
// ref("[Terme]") rend son lien, ou null : le nom seul, en texte.

export const escapeHtml = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const link = (url, label) => '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
// Ponctuation finale d'une adresse nue : elle termine la phrase, pas le lien.
const trimUrl = (url) => {
  const m = url.match(/[.,;:!?»"')\]]+$/);
  let end = m ? m[0] : "";
  // Une parenthèse fermante appartient au lien si elle en ferme une ouverte.
  while (end.startsWith(")") && (url.slice(0, -end.length).match(/\(/g) || []).length > (url.slice(0, -end.length).match(/\)/g) || []).length)
    end = end.slice(1);
  return end ? [url.slice(0, -end.length), end] : [url, ""];
};

// Référence citée : @ en début de mot, identifiant en majuscules.
const refMark = /(^|[^\w@])@((?:WIKI|Q)-\d+)\b/gi;
const nameMark = /(^|[^\w@])@\[([^\]\n]{1,120})\]/g;
// Une ligne : code, liens, adresses et références mis de côté, puis gras et
// italique sur le texte échappé.
export function inline(text, ref) {
  const kept = [];
  const keep = (html) => "\u0000" + (kept.push(html) - 1) + "\u0000";
  let s = String(text ?? "").replace(/\u0000/g, "");
  s = s.replace(/`([^`\n]+)`/g, (_, code) => keep("<code>" + escapeHtml(code) + "</code>"));
  s = s.replace(nameMark, (all, before, name) => before + keep(ref?.("[" + name.trim() + "]") || escapeHtml(name.trim())));
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => keep(link(url, escapeHtml(label))));
  s = s.replace(/<?(https?:\/\/[^\s<>]+)>?/g, (all, raw) => {
    const [url, rest] = trimUrl(raw);
    return keep(link(url, escapeHtml(url))) + escapeHtml(rest);
  });
  if (ref)
    s = s.replace(refMark, (all, before, id) => {
      const html = ref(id.toUpperCase());
      return html ? before + keep(html) : all;
    });
  s = escapeHtml(s)
    .replace(/\*\*(?=\S)([^*]*?\S)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^\w])__(?=\S)(.*?\S)__(?!\w)/g, "$1<strong>$2</strong>")
    .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?![*\w])/g, "$1<em>$2</em>")
    .replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}

const rule = /^\s*([-*_])(\s*\1){2,}\s*$/;
const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;

// Texte complet en HTML. heading : niveau du premier titre (# → h<heading>).
export function markdown(text, heading = 3, ref = null) {
  const span = (t) => inline(t, ref);
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").trim().split("\n");
  const out = [];
  let para = [];
  const flush = () => {
    if (para.length) out.push("<p>" + para.map(span).join("<br>") + "</p>");
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      flush();
      continue;
    }
    if (rule.test(line)) {
      flush();
      out.push("<hr>");
      continue;
    }
    const title = line.match(/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (title) {
      flush();
      const n = Math.min(6, heading + title[1].length - 1);
      out.push("<h" + n + ">" + span(title[2]) + "</h" + n + ">");
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ""));
      i--;
      out.push("<blockquote>" + markdown(quote.join("\n"), heading, ref) + "</blockquote>");
      continue;
    }
    const first = line.match(item);
    if (first) {
      flush();
      const ordered = !!first[1],
        items = [];
      while (i < lines.length) {
        if (rule.test(lines[i])) break;
        const m = lines[i].match(item);
        if (m && !!m[1] === ordered) items.push(m[2]);
        // Ligne en retrait : suite de l'élément précédent.
        else if (lines[i].trim() && /^\s+/.test(lines[i]) && !m) items[items.length - 1] += "\n" + lines[i].trim();
        else break;
        i++;
      }
      i--;
      const start = ordered && first[1] !== "1" ? ' start="' + Number(first[1]) + '"' : "";
      const tag = ordered ? "ol" : "ul";
      out.push("<" + tag + start + ">" + items.map((x) => "<li>" + x.split("\n").map(span).join("<br>") + "</li>").join("") + "</" + tag + ">");
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return out.join("");
}

// Texte sur une ligne, sans marques (aperçus des listes).
export const plainText = (text) =>
  String(text ?? "")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(nameMark, "$1$2")
    .replace(/^\s*(#{1,6}|>|[-*•]|\d+[.)])\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
