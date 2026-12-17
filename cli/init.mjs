// Installe arbitr dans un dépôt : configuration, base locale ignorée par git,
// dossier du wiki, serveur MCP pour les agents et consigne dans AGENTS.md.
import { existsSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { configFile, defaultName, openProject } from "./project.mjs";
import { syncWiki } from "./wiki-files.mjs";

const agentNote = (wiki) => `
## arbitr

Les décisions validées du projet sont publiées par arbitr dans \`${wiki}/\`, une fiche par décision, avec la citation de la réunion ou du document d'origine. Consulte-les avant d'implémenter une règle métier. Ces fichiers sont générés : pour proposer une décision ou une modification, passe par le serveur MCP \`arbitr\`. Une remarque, une suggestion ou un problème sur arbitr lui-même se remonte à son développeur avec \`report_arbitr_feedback\`, après accord de l'utilisateur.
`;

function dependsOnArbitr(root) {
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    return !!(pkg.dependencies?.arbitr || pkg.devDependencies?.arbitr);
  } catch {
    return false;
  }
}

export function init(root, log) {
  const done = [];
  if (!existsSync(join(root, configFile))) {
    writeFileSync(
      join(root, configFile),
      JSON.stringify(
        { name: defaultName(root), wiki: "docs/arbitr", port: 4173, agent: "claude" },
        null,
        2,
      ) + "\n",
    );
    done.push(configFile);
  }
  const config = JSON.parse(readFileSync(join(root, configFile), "utf8"));
  const wiki = config.wiki || "docs/arbitr";

  const ignore = join(root, ".gitignore");
  const ignored = existsSync(ignore) ? readFileSync(ignore, "utf8") : "";
  if (!/^\/?\.arbitr\/?$/m.test(ignored)) {
    appendFileSync(ignore, (ignored && !ignored.endsWith("\n") ? "\n" : "") + ".arbitr/\n");
    done.push(".gitignore");
  }

  const mcpFile = join(root, ".mcp.json");
  const mcp = existsSync(mcpFile) ? JSON.parse(readFileSync(mcpFile, "utf8")) : {};
  if (!mcp.mcpServers?.arbitr) {
    // arbitr dans les dépendances du projet : npx ; sinon installé sur la
    // machine (npm install -g), par exemple pour un projet qui n'est pas en
    // JavaScript.
    mcp.mcpServers = {
      ...mcp.mcpServers,
      arbitr: dependsOnArbitr(root) ? { command: "npx", args: ["arbitr", "mcp"] } : { command: "arbitr", args: ["mcp"] },
    };
    writeFileSync(mcpFile, JSON.stringify(mcp, null, 2) + "\n");
    done.push(".mcp.json");
  }

  const agents = join(root, "AGENTS.md"),
    claude = join(root, "CLAUDE.md");
  const has = (f) => existsSync(f) && /^## arbitr$/m.test(readFileSync(f, "utf8"));
  if (!has(agents) && !has(claude)) {
    const target = existsSync(agents) || !existsSync(claude) ? agents : claude;
    appendFileSync(target, (existsSync(target) ? "" : "# Consignes pour les agents\n") + agentNote(wiki));
    done.push(target === agents ? "AGENTS.md" : "CLAUDE.md");
  }
  // Claude Code lit CLAUDE.md : il importe AGENTS.md s'il ne le fait pas déjà.
  if (existsSync(agents) && has(agents)) {
    const text = existsSync(claude) ? readFileSync(claude, "utf8") : "";
    if (!/^@AGENTS\.md$/m.test(text)) {
      writeFileSync(claude, "@AGENTS.md\n" + (text ? "\n" + text : ""));
      done.push("CLAUDE.md");
    }
  }

  const p = openProject(root);
  return syncWiki(p).then(() => {
    done.push(wiki + "/", ".arbitr/");
    log("arbitr est installé dans " + root);
    log("Créé ou mis à jour : " + [...new Set(done)].join(", "));
    p.db.close();
  });
}
