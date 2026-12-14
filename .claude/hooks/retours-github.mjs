// Début de session : retours sur arbitr ouverts dans les issues GitHub du dépôt
// (package.json, bugs), signalés à l'utilisateur et à Claude. Silencieux si gh
// manque ou échoue.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url)));
const repo = (pkg.bugs?.url || "").match(/github\.com\/([^/]+\/[^/]+?)\/issues/)?.[1];
if (!repo) process.exit(0);
let issues;
try {
  const out = execFileSync("gh", ["issue", "list", "--repo", repo, "--state", "open", "--limit", "100", "--json", "number,title"], {
    encoding: "utf8",
    timeout: 15000,
    stdio: ["ignore", "pipe", "ignore"],
  });
  issues = JSON.parse(out || "[]");
} catch {
  process.exit(0);
}
const n = issues.length;
const message = n ? n + " retour" + (n > 1 ? "s ouverts" : " ouvert") + " sur GitHub (" + repo + ")" : "Aucun retour ouvert sur GitHub (" + repo + ")";
const list = issues.map((i) => "- #" + i.number + " " + i.title).join("\n");
console.log(
  JSON.stringify({
    systemMessage: message + (n ? " : " + issues.map((i) => "#" + i.number).join(", ") : "") + ".",
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext:
        message +
        (n ? ". Ce sont des retours sur arbitr (outil report_arbitr_feedback ou bouton « Retour ») ; signale-les à l'utilisateur en début de session, `gh issue view <n>` pour le détail :\n" + list : "."),
    },
  }),
);
