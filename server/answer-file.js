// Fichier des réponses d'une partie prenante, rempli dans le document qu'on lui
// a envoyé (server/party.js) puis déposé comme source. Une ligne d'en-tête,
// puis une section par point répondu :
//
//   Réponses de EuroCRM au document « Points à trancher – Portail client » du 14 décembre 2026
//
//   ## Q-12 · Titre de la question
//
//   La réponse, sur une ou plusieurs lignes.
export const answersHeading = (party, title, date) => "Réponses de " + party + " au document « " + title + " » du " + date;
const heading = /^Réponses de .+ au document « .+ » du .+$/m;
const section = /^## (Q|WIKI)-(\d+) · .*$/gim;
// Sections répondues : identifiant et texte, tel qu'il figure dans le fichier.
// Un texte qui n'a pas l'en-tête n'est pas un fichier de réponses.
export function parseAnswerFile(text) {
  const start = String(text ?? "").search(heading);
  if (start < 0) return [];
  const body = text.slice(start);
  const marks = [...body.matchAll(section)];
  return marks
    .map((m, i) => ({
      ref: m[1].toUpperCase() + "-" + Number(m[2]),
      text: body.slice(m.index + m[0].length, marks[i + 1]?.index ?? body.length).trim(),
    }))
    .filter((x) => x.text);
}
