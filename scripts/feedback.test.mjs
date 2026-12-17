import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { builtCommit, ownCommit, repo } from "../cli/feedback.mjs";

const retour = {
  kind: "Bug",
  title: "Le glisser-déposer ne marche pas sur tablette",
  description: "Impossible de déplacer une carte dans la vue Maturité.",
  steps: "Ouvrir la vue Maturité sur une tablette, glisser une carte.",
  expected: "La carte change de colonne.",
  actual: "Rien ne se passe.",
};

test("retour sur arbitr : consignes et outil proposés aux agents", async (t) => {
  const { call } = testEnv(t);
  const init = await call("/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.match(init.result.instructions, /Retours sur arbitr/);
  assert.match(init.result.instructions, /report_arbitr_feedback avec send=false/);
  const tools = await call("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  const def = tools.result.tools.find((x) => x.name === "report_arbitr_feedback");
  assert.deepEqual(def.inputSchema.required, ["kind", "title", "description", "send"]);
  assert.equal(repo, "CyrilAnac/arbitr");
});

test("retour sur arbitr : aperçu exact, puis issue créée ou lien pré-rempli", async (t) => {
  const { tool, call, env } = testEnv(t);
  await tool("report_arbitr_feedback", { ...retour, kind: "Plainte", send: false }, true);

  // Sans gh (env.FEEDBACK absent) : aperçu, puis lien de création pré-rempli.
  const preview = await tool("report_arbitr_feedback", { ...retour, send: false });
  assert.equal(preview.issue.title, "[Bug] " + retour.title);
  assert.match(preview.issue.body, /^Impossible de déplacer/);
  assert.match(preview.issue.body, /### Étapes\n\nOuvrir la vue Maturité/);
  assert.match(preview.issue.body, /### Constaté\n\nRien ne se passe\./);
  assert.match(preview.issue.body, /- Envoyé depuis : agent \(Claude Code\)/);
  assert.equal(preview.public, true);
  const manual = new URL(preview.manual_url);
  assert.equal(manual.origin + manual.pathname, "https://github.com/CyrilAnac/arbitr/issues/new");
  assert.equal(manual.searchParams.get("title"), preview.issue.title);
  const offline = await tool("report_arbitr_feedback", { ...retour, send: true });
  assert.equal(offline.sent, false);
  assert.equal(offline.manual_url, preview.manual_url);

  // Avec gh : contexte technique joint, issues proches, création du texte montré.
  const created = [];
  env.FEEDBACK = {
    repo: async () => "CyrilAnac/arbitr",
    context: async () => ({ arbitr: "0.1.0 · abc1234", node: "v22.13.0", os: "darwin arm64" }),
    similar: async () => [{ number: 3, title: "Glisser-déposer", url: "https://github.com/CyrilAnac/arbitr/issues/3", state: "OPEN" }],
    create: async (issue) => {
      created.push(issue);
      return { url: "https://github.com/CyrilAnac/arbitr/issues/7" };
    },
  };
  const ui = { kind: "Suggestion", title: "Trier les tickets", description: "Par livraison.", context: { view: "Tickets", browser: "Firefox" } };
  const shown = await call("/api/feedback", { ...ui, send: false });
  assert.deepEqual(shown.similar.map((x) => x.number), [3]);
  assert.match(shown.issue.body, /- arbitr : 0\.1\.0 · abc1234\n- Node : v22\.13\.0\n- Système : darwin arm64\n- Vue : Tickets\n- Navigateur : Firefox\n- Envoyé depuis : interface d'arbitr/);
  const sent = await call("/api/feedback", { ...ui, send: true });
  assert.deepEqual(sent, { sent: true, url: "https://github.com/CyrilAnac/arbitr/issues/7", repo: "CyrilAnac/arbitr" });
  assert.deepEqual(created, [shown.issue]);

  // gh présent mais en échec (pas connecté) : la raison et le lien pré-rempli.
  env.FEEDBACK.create = async () => ({ reason: "gh auth login requis." });
  const failed = await call("/api/feedback", { ...ui, send: true });
  assert.equal(failed.sent, false);
  assert.equal(failed.reason, "gh auth login requis.");
  assert.match(failed.manual_url, /^https:\/\/github\.com\/CyrilAnac\/arbitr\/issues\/new\?title=/);
});

test("version dans un retour : le commit d'arbitr, jamais celui d'un dépôt qui l'entoure", () => {
  // Dossier d'arbitr lié : son commit.
  assert.match(ownCommit(new URL("..", import.meta.url).pathname), /^[0-9a-f]{7,}$/);
  // Installé par npm dans un dossier suivi par git (Homebrew, projet) : aucun.
  const outer = mkdtempSync(join(tmpdir(), "arbitr-"));
  execFileSync("git", ["init", "-q", outer]);
  execFileSync("git", ["-C", outer, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"]);
  const installed = join(outer, "lib/node_modules/arbitr");
  mkdirSync(installed, { recursive: true });
  assert.equal(ownCommit(installed), "");
});

test("version dans un retour : commit écrit par l'archive GitHub installée par npm", () => {
  const arbitr = new URL("..", import.meta.url).pathname;
  // Dossier d'arbitr : marqueurs non remplacés.
  assert.equal(builtCommit(arbitr), "");
  assert.match(readFileSync(join(arbitr, ".gitattributes"), "utf8"), /^cli\/version\.json export-subst$/m);
  // git archive (archive de GitHub) remplace les marqueurs.
  const dir = mkdtempSync(join(tmpdir(), "arbitr-"));
  mkdirSync(join(dir, "cli"));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" });
  git("init", "-q");
  writeFileSync(join(dir, ".gitattributes"), readFileSync(join(arbitr, ".gitattributes")));
  writeFileSync(join(dir, "cli/version.json"), readFileSync(join(arbitr, "cli/version.json")));
  git("add", "-A");
  git("commit", "-qm", "x");
  const out = mkdtempSync(join(tmpdir(), "arbitr-"));
  execFileSync("sh", ["-c", `git -C "${dir}" archive HEAD | tar -x -C "${out}"`]);
  assert.equal(builtCommit(out), git("log", "-1", "--format=%h (%cs)").trim());
});
