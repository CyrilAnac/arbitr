// Historique partagé d'une fiche : les versions de son fichier Markdown dans
// git. Chaque version porte son numéro de révision (en-tête « revision »),
// l'auteur et la date du commit qui l'a introduite.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { promisify } from "node:util";
import { ficheFiles, parse } from "./wiki-files.mjs";

const run = promisify(execFile);
const git = async (root, args) => (await run("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 })).stdout;

// null : pas de dépôt git (historique indisponible). Sinon { versions }, de
// la plus ancienne à la plus récente, une par révision.
export async function gitHistory(root, wikiDir, id) {
  const dir = join(root, wikiDir);
  let file = null;
  try {
    // Fiche en vigueur ou en réflexion (sous-dossier) : git suit le déplacement.
    for (const name of ficheFiles(dir)) {
      if (parse(readFileSync(join(dir, name), "utf8"))?.id === id) {
        file = relative(root, join(dir, name));
        break;
      }
    }
  } catch {}
  try {
    await git(root, ["rev-parse", "--git-dir"]);
  } catch {
    return null;
  }
  if (!file) return { versions: [] };
  let log = "";
  try {
    // Une fiche renommée (titre changé) garde son historique.
    log = await git(root, ["log", "--follow", "--name-only", "--format=%x1e%H%x1f%an%x1f%aI", "--", file]);
  } catch {
    return { versions: [] };
  }
  const byRev = new Map();
  // Du plus récent au plus ancien : on garde, pour chaque révision, le commit qui l'a introduite.
  for (const record of log.split("\x1e").filter((x) => x.trim())) {
    const [head, ...names] = record.split("\n");
    const [commit, author, date] = head.split("\x1f");
    const path = names.filter(Boolean).at(-1);
    if (!path) continue;
    let fiche;
    try {
      fiche = parse(await git(root, ["show", commit + ":" + path]));
    } catch {
      continue;
    }
    if (!fiche || fiche.id !== id || !Number.isInteger(fiche.revision)) continue;
    byRev.set(fiche.revision, { ...fiche, commit, author, date });
  }
  return { versions: [...byRev.values()].sort((a, b) => a.revision - b.revision) };
}
