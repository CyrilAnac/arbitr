// Retours sur arbitr : une issue GitHub dans le dépôt d'arbitr (package.json,
// « bugs »), créée avec gh. Sans gh ou sans connexion, le serveur renvoie un
// lien de création pré-rempli que l'utilisateur ouvre lui-même.
import { execFile, execFileSync, spawn } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8"));
export const repo = (pkg.bugs?.url || "").match(/github\.com\/([^/]+\/[^/]+?)\/issues/)?.[1] || "";
const ghEnv = { ...process.env, GH_PROMPT_DISABLED: "1", NO_COLOR: "1" };

// Version d'arbitr, et son commit quand le paquet est un dépôt git (dossier
// d'arbitr lié). Installé par npm (même depuis GitHub), il n'en a pas : le
// dépôt git qui l'entoure (Homebrew, projet) n'est pas le sien.
let version = null;
export function arbitrVersion() {
  if (version) return version;
  version = pkg.version + (ownCommit(join(here, "..")) ? " · " + ownCommit(join(here, "..")) : "");
  return version;
}
export function ownCommit(dir) {
  try {
    const [top, commit] = execFileSync("git", ["-C", dir, "rev-parse", "--show-toplevel", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .split("\n");
    return realpathSync(top) === realpathSync(dir) ? commit : "";
  } catch {
    return "";
  }
}

export const context = () => ({
  arbitr: arbitrVersion(),
  node: process.version,
  os: process.platform + " " + process.arch,
});

// Issues proches (ouvertes ou fermées), pour éviter les doublons. [] si gh manque.
export async function similar(title) {
  if (!repo) return [];
  try {
    const { stdout } = await promisify(execFile)(
      "gh",
      ["issue", "list", "--repo", repo, "--state", "all", "--limit", "5", "--search", title, "--json", "number,title,url,state"],
      { env: ghEnv, timeout: 20000 },
    );
    return JSON.parse(stdout || "[]");
  } catch {
    return [];
  }
}

// { url } si l'issue est créée, sinon { reason }.
export function create({ title, body }) {
  if (!repo) return Promise.resolve({ reason: "Dépôt d'arbitr inconnu." });
  return new Promise((resolve) => {
    let out = "",
      err = "";
    let child;
    try {
      child = spawn("gh", ["issue", "create", "--repo", repo, "--title", title, "--body-file", "-"], {
        env: ghEnv,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (e) {
      resolve({ reason: e.message });
      return;
    }
    const timer = setTimeout(() => child.kill(), 30000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) =>
      resolve({ reason: e.code === "ENOENT" ? "GitHub CLI (gh) n'est pas installé." : e.message }),
    );
    child.on("close", (code) => {
      clearTimeout(timer);
      const url = out.match(/https:\/\/github\.com\/\S+\/issues\/\d+/)?.[0];
      if (code === 0 && url) resolve({ url });
      else resolve({ reason: (err || out).trim().split("\n")[0] || "gh a échoué (code " + code + ")." });
    });
    child.stdin.end(body);
  });
}
