import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  existsSync,
  rmSync,
  cpSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init } from "../cli/init.mjs";
import { openProject, suggestDestination } from "../cli/project.mjs";
import { execFileSync } from "node:child_process";
import { syncWiki } from "../cli/wiki-files.mjs";
import { elapse } from "./test-env.mjs";

function repo() {
  const root = mkdtempSync(join(tmpdir(), "arbitr-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "@acme/portail-client" }));
  return root;
}
async function setup(t, root = repo()) {
  await init(root, () => {});
  const p = openProject(root);
  t.after(() => p.db.close());
  const get = async (path) => (await p.call(path)).json();
  const state = () => get("/api/state");
  const dir = join(root, "docs/arbitr");
  const read = (file) => readFileSync(join(dir, file), "utf8");
  // Fiches et index du dossier du wiki (sans ses sous-dossiers).
  const files = () => readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  // Fiche décidée par défaut : elle entre dans le wiki en vigueur.
  async function approve(card, { ticket, ...extra } = {}) {
    const res = await p.call("/api/review", {
      ...card,
      outcome: ticket ? "ticket" : "wiki",
      maturity: "Décidé",
      scope: "Inclus",
      ...extra,
    });
    assert.equal(res.status, 200, JSON.stringify(await res.json()));
  }
  async function submit(title, quote) {
    await p.tool("submit_proposals", {
      source: { title: "Atelier", transcript: quote },
      points: [{ title, body: title + ".", category: "Règle métier", quote }],
    });
    return (await state()).proposals.find((x) => x.title === title);
  }
  return { root, p, dir, read, files, state, approve, submit, sync: () => syncWiki(p, (...m) => console.log("[sync]", ...m)) };
}

test("init installe arbitr dans un dépôt sans écraser l'existant", async () => {
  const root = repo();
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "@acme/portail-client", devDependencies: { arbitr: "file:../arbitr" } }));
  writeFileSync(join(root, "CLAUDE.md"), "Consignes existantes.\n");
  await init(root, () => {});
  await init(root, () => {});
  const config = JSON.parse(readFileSync(join(root, "arbitr.config.json"), "utf8"));
  assert.equal(config.name, "Portail client");
  assert.equal(readFileSync(join(root, ".gitignore"), "utf8"), ".arbitr/\n");
  const server = (dir) => JSON.parse(readFileSync(join(dir, ".mcp.json"), "utf8")).mcpServers.arbitr;
  assert.deepEqual(server(root), { command: "npx", args: ["arbitr", "mcp"] });
  // Sans arbitr dans les dépendances (projet qui n'est pas en JavaScript) : la commande installée.
  const other = mkdtempSync(join(tmpdir(), "arbitr-"));
  await init(other, () => {});
  assert.deepEqual(server(other), { command: "arbitr", args: ["mcp"] });
  const claude = readFileSync(join(root, "CLAUDE.md"), "utf8");
  assert.equal(claude.match(/^## arbitr$/gm).length, 1);
  assert.ok(claude.startsWith("Consignes existantes."));
  assert.ok(!existsSync(join(root, "AGENTS.md")));
});

test("une validation est écrite dans le dépôt, puis le dépôt fait foi", async (t) => {
  const r = await setup(t);
  assert.deepEqual([(await r.state()).project.id, (await r.state()).project.name], ["portail-client", "Portail client"]);
  const card = await r.submit("Clôture d'un dossier", "Seul le responsable clôture.");
  await r.approve(card);
  await r.sync();
  assert.deepEqual(r.files(), ["README.md", "cloture-d-un-dossier.md"]);
  const fiche = r.read("cloture-d-un-dossier.md");
  assert.match(fiche, /^---\narbitr: .+\nref: WIKI-1\nrevision: 1\n/);
  assert.match(r.read("README.md"), /^- WIKI-1 · \[Clôture d'un dossier\]\(cloture-d-un-dossier\.md\)$/m);
  assert.equal(await r.sync(), 0);
  const id = fiche.match(/arbitr: (.+)/)[1];
  const entry = async () => (await r.state()).entries.find((e) => e.entry_id === id);

  // Retouche à la main : une carte à trancher, le fichier n'est pas écrasé.
  const edited = fiche.replace("Clôture d'un dossier.", "Seul le responsable désigné clôture.");
  writeFileSync(join(r.dir, "cloture-d-un-dossier.md"), edited);
  await r.sync();
  await r.sync();
  let edits = (await r.state()).proposals.filter((x) => x.origin === "repo" && x.status === "pending");
  assert.equal(edits.length, 1);
  assert.equal(edits[0].body, "Seul le responsable désigné clôture.");
  assert.equal(edits[0].target, id);
  assert.equal(r.read("cloture-d-un-dossier.md"), edited);
  assert.equal((await entry()).body, "Clôture d'un dossier.");
  assert.equal((await r.p.call("/api/comments", { proposal: edits[0].id, body: "Pourquoi ce changement ?" })).status, 200);

  // Défaite à la main : la carte quitte l'arbitrage, écartée avec son commentaire.
  writeFileSync(join(r.dir, "cloture-d-un-dossier.md"), fiche);
  await r.sync();
  let s = await r.state();
  assert.equal(s.proposals.filter((x) => x.origin === "repo" && x.status === "pending").length, 0);
  assert.equal(s.proposals.find((x) => x.id === edits[0].id).status, "rejected");
  assert.deepEqual(s.comments.filter((c) => c.proposal === edits[0].id).map((c) => c.body), ["Pourquoi ce changement ?"]);
  assert.equal(await r.sync(), 0);

  // Refusée : le fichier reprend la version publiée.
  writeFileSync(join(r.dir, "cloture-d-un-dossier.md"), edited);
  await r.sync();
  edits = (await r.state()).proposals.filter((x) => x.origin === "repo" && x.status === "pending");
  assert.equal(edits.length, 1);
  await r.approve(edits[0], { outcome: "rejected" });
  await r.sync();
  assert.equal(r.read("cloture-d-un-dossier.md"), fiche);

  // Validée : la retouche devient la révision 2, avec la source d'origine.
  writeFileSync(join(r.dir, "cloture-d-un-dossier.md"), edited);
  await r.sync();
  edits = (await r.state()).proposals.filter((x) => x.origin === "repo" && x.status === "pending");
  await r.approve(edits[0]);
  await r.sync();
  const v2 = r.read("cloture-d-un-dossier.md");
  assert.match(v2, /revision: 2/);
  assert.match(v2, /source: "Atelier"/);
  assert.match(v2, /Seul le responsable désigné clôture\./);
  assert.equal(await r.sync(), 0);

  // git pull : une révision plus récente est adoptée telle quelle.
  const pulled = v2
    .replace("revision: 2", "revision: 3")
    .replace("# Clôture d'un dossier", "# Clôture par le responsable");
  writeFileSync(join(r.dir, "cloture-d-un-dossier.md"), pulled);
  await r.sync();
  assert.equal((await entry()).entry_rev, 3);
  assert.equal((await entry()).title, "Clôture par le responsable");
  assert.equal((await r.state()).proposals.filter((x) => x.status === "pending").length, 0);
  assert.match(r.read("README.md"), /Clôture par le responsable/);

  // Changement de branche : la fiche disparaît puis revient.
  rmSync(join(r.dir, "cloture-d-un-dossier.md"));
  await r.sync();
  assert.equal((await entry()).published, 0);
  assert.match(r.read("README.md"), /Aucune fiche validée/);
  writeFileSync(join(r.dir, "cloture-d-un-dossier.md"), pulled);
  await r.sync();
  assert.equal((await entry()).published, 1);
  assert.equal((await r.state()).proposals.filter((x) => x.status === "pending").length, 0);

  // Fichiers écrits par l'équipe : jamais touchés.
  writeFileSync(join(r.dir, "notes.md"), "# Notes de l'équipe\n");
  await r.sync();
  assert.equal(r.read("notes.md"), "# Notes de l'équipe\n");
});

test("clone et git pull : les fiches du dépôt remplissent le wiki", async (t) => {
  const a = await setup(t);
  const card = await a.submit("Export CSV", "On prévoit un export CSV.");
  await a.approve(card);
  await a.sync();
  // Un collègue clone le dépôt : même dossier docs/arbitr, base vide.
  const clone = repo();
  cpSync(a.dir, join(clone, "docs/arbitr"), { recursive: true });
  const b = await setup(t, clone);
  await b.sync();
  const wiki = await (await b.p.call("/api/wiki")).json();
  assert.deepEqual(
    wiki.map((e) => [e.title, e.revision, e.source.title, e.source.quote]),
    [["Export CSV", 1, "Atelier", "On prévoit un export CSV."]],
  );
  assert.equal(b.read("export-csv.md"), a.read("export-csv.md"));
  assert.equal(await b.sync(), 0);
  // La fiche adoptée se révise normalement dans le clone.
  const e = (await b.state()).entries[0];
  const s = await (await b.p.call("/api/source?id=" + e.source)).json();
  await b.p.call("/api/import", {
    source: { title: s.title, transcript: s.transcript },
    points: [{ title: "Export CSV des dossiers", body: "Export CSV.", category: "Règle métier", quote: "On prévoit un export CSV.", target: e.entry_id, base_rev: 1 }],
  });
  const revision = (await b.state()).proposals.find((x) => x.status === "pending");
  await b.approve(revision);
  await b.sync();
  assert.deepEqual(b.files(), ["README.md", "export-csv-des-dossiers.md"]);
  assert.match(b.read("export-csv-des-dossiers.md"), /revision: 2/);

  // Pendant ce temps, A valide aussi une révision 2 : au pull, le dépôt l'emporte.
  const local = (await a.state()).entries[0];
  const sa = await (await a.p.call("/api/source?id=" + local.source)).json();
  await a.p.call("/api/import", {
    source: { title: sa.title, transcript: sa.transcript },
    points: [{ title: "Export CSV mensuel", body: "Export mensuel.", category: "Règle métier", quote: "On prévoit un export CSV.", target: local.entry_id, base_rev: 1 }],
  });
  await a.approve((await a.state()).proposals.find((x) => x.status === "pending"));
  rmSync(join(a.dir, "export-csv.md"));
  writeFileSync(
    join(a.dir, "export-csv-des-dossiers.md"),
    b.read("export-csv-des-dossiers.md").replace("revision: 2", "revision: 3"),
  );
  await a.sync();
  assert.deepEqual(a.files(), ["README.md", "export-csv-des-dossiers.md"]);
  assert.equal((await a.state()).entries[0].title, "Export CSV des dossiers");
});

test("identifiants WIKI-<n> : attribués à la publication, stables, doublons réunis par git renumérotés", async (t) => {
  const a = await setup(t);
  const refs = async (x) =>
    Object.fromEntries((await x.state()).entries.filter((e) => e.published).map((e) => [e.title, e.ref]));
  await a.approve(await a.submit("Clôture", "Seul le responsable clôture."));
  await a.approve(await a.submit("Relance", "Relance après 7 jours."));
  // Glossaire : pas d'identifiant.
  await a.p.call("/api/wiki/create", { title: "Dossier", body: "Demande du client.", category: "Glossaire" });
  assert.deepEqual(await refs(a), { Clôture: 1, Relance: 2, Dossier: null });
  await a.sync();
  assert.match(a.read("relance.md"), /\nref: WIKI-2\n/);
  assert.doesNotMatch(a.read("dossier.md"), /\nref:/);

  // Changement de type : l'identifiant reste.
  const relance = (await a.state()).entries.find((e) => e.title === "Relance");
  await a.p.call("/api/wiki/update", { entry: relance.entry_id, base_rev: 1, changes: { category: "Décision projet" } });
  assert.equal((await refs(a)).Relance, 2);

  // Recherche exacte et cible d'une mise à jour par identifiant.
  const found = await a.p.tool("read_wiki", { query: "WIKI-2" });
  assert.deepEqual(found.map((e) => [e.ref, e.title]), [["WIKI-2", "Relance"]]);
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Relance après 7 jours." },
    points: [{ title: "Relance hebdomadaire", body: "Relance.", category: "Décision projet", quote: "Relance après 7 jours.", target: "WIKI-2", base_rev: 2 }],
  });
  assert.equal((await a.state()).proposals.find((x) => x.title === "Relance hebdomadaire").target, relance.entry_id);
  await a.sync();

  // Deux postes publient en parallèle : chacun attribue WIKI-3.
  const clone = repo();
  cpSync(a.dir, join(clone, "docs/arbitr"), { recursive: true });
  const b = await setup(t, clone);
  await b.sync();
  assert.deepEqual(await refs(b), await refs(a));
  await a.approve(await a.submit("Export", "Export CSV."));
  await b.approve(await b.submit("Archivage", "Archivage après un an."));
  await a.sync();
  await b.sync();
  assert.equal((await refs(a)).Export, 3);
  assert.equal((await refs(b)).Archivage, 3);
  // git réunit les deux branches : chaque poste aboutit aux mêmes numéros.
  cpSync(b.dir, a.dir, { recursive: true });
  await a.sync();
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  const merged = await refs(a);
  assert.deepEqual([merged.Export, merged.Archivage].sort(), [3, 4]);
  assert.deepEqual(await refs(b), merged);
  for (const f of a.files()) assert.equal(b.read(f), a.read(f), f);
  assert.match(a.read("README.md"), /^- WIKI-4 · /m);
  assert.equal(await a.sync(), 0);
  assert.equal(await b.sync(), 0);
});

test("archivage : la fiche reste lisible, marquée, partagée par git, puis restaurée", async (t) => {
  const a = await setup(t);
  await a.approve(await a.submit("Export PDF", "Export PDF des dossiers."));
  await a.approve(await a.submit("Relance", "Relance après 7 jours."));
  await a.sync();
  const fiche = async (x, title) => (await x.state()).entries.find((e) => e.title === title);
  let e = await fiche(a, "Export PDF");
  // Une mise à jour en attente sur la fiche est écartée par l'archivage.
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Export PDF des dossiers." },
    points: [{ title: "Export PDF mensuel", body: "Mensuel.", category: "Règle métier", quote: "Export PDF des dossiers.", target: "WIKI-1", base_rev: 1 }],
  });
  const post = (path, body) => a.p.call(path, body);
  assert.equal((await post("/api/wiki/archive", { entry: e.entry_id, base_rev: 1, archived: true, reason: "Remplacé par l'export CSV." })).status, 200);
  assert.equal((await post("/api/wiki/archive", { entry: e.entry_id, base_rev: 2, archived: true })).status, 409);
  const s = await a.state();
  e = s.entries.find((x) => x.entry_id === e.entry_id);
  assert.deepEqual([e.entry_rev, e.ref, !!e.archived_at, e.archive_reason], [2, 1, true, "Remplacé par l'export CSV."]);
  const update = s.proposals.find((x) => x.title === "Export PDF mensuel");
  assert.equal(update.status, "rejected");
  assert.deepEqual(
    s.comments.filter((c) => c.proposal === update.id).map((c) => [c.author, c.body]),
    [["arbitr", "Fiche archivée : mise à jour écartée."]],
  );

  // Plus de mise à jour ni de révision directe ; une carte qui la cible est refusée.
  assert.equal((await post("/api/wiki/update", { entry: e.entry_id, base_rev: 2, changes: { title: "Autre" } })).status, 409);
  await assert.rejects(
    a.p.tool("submit_proposals", {
      source: { title: "Atelier", transcript: "Export PDF des dossiers." },
      points: [{ title: "Export PDF", body: "Retour.", category: "Règle métier", quote: "Export PDF des dossiers.", target: "WIKI-1", base_rev: 2 }],
    }),
    /archivée/,
  );

  // Les agents la lisent toujours, marquée, après les fiches en vigueur.
  const wiki = await a.p.tool("read_wiki", {});
  assert.deepEqual(
    wiki.map((x) => [x.ref, x.status, x.archive_reason]),
    [["WIKI-2", "en vigueur", undefined], ["WIKI-1", "archivée", "Remplacé par l'export CSV."]],
  );

  // Dans le dépôt : le fichier reste, avec l'archivage en en-tête et sous le titre.
  await a.sync();
  const file = a.read("export-pdf.md");
  assert.match(file, /\narchivee: "\d{4}-\d\d-\d\d"\nmotif_archivage: "Remplacé par l'export CSV\."\n/);
  assert.match(file, /# Export PDF\n\n\*\*Fiche archivée le \d\d\/\d\d\/\d{4}\*\*, elle n'est plus en vigueur\. Motif : Remplacé par l'export CSV\.\n\nExport PDF\.\n/);
  const index = a.read("README.md");
  assert.match(index, /## Archivées\n\n- WIKI-1 · \[Export PDF\]\(export-pdf\.md\) — archivée le /);
  assert.doesNotMatch(index.split("## Archivées")[0], /Export PDF/);
  assert.equal(await a.sync(), 0);

  // Un collègue récupère le dépôt : la fiche arrive archivée, sans retouche à trancher.
  const clone = repo();
  cpSync(a.dir, join(clone, "docs/arbitr"), { recursive: true });
  const b = await setup(t, clone);
  await b.sync();
  const got = await fiche(b, "Export PDF");
  assert.deepEqual([got.ref, !!got.archived_at, got.archive_reason], [1, true, "Remplacé par l'export CSV."]);
  assert.equal((await b.state()).proposals.filter((x) => x.status === "pending").length, 0);
  assert.equal(b.read("export-pdf.md"), file);

  // Restaurée : nouvelle révision, le fichier redevient une fiche en vigueur.
  assert.equal((await post("/api/wiki/archive", { entry: e.entry_id, base_rev: 2, archived: false })).status, 200);
  await a.sync();
  assert.doesNotMatch(a.read("export-pdf.md"), /archivee|Fiche archivée/);
  assert.match(a.read("export-pdf.md"), /\nrevision: 3\n/);
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  assert.equal((await fiche(b, "Export PDF")).archived_at, null);
  assert.deepEqual(
    (await (await a.p.call("/api/wiki/history?entry=" + e.entry_id)).json()).revisions.map((v) => [v.rev, v.origin, !!v.archived_at]),
    [[3, "restore", false], [2, "archive", true], [1, "arbitrage", false]],
  );
});

test("destination et procédure des tickets : écrites par un agent dans arbitr.tickets.md, relues à chaque appel", async (t) => {
  const r = await setup(t);
  execFileSync("git", ["init", "-q"], { cwd: r.root });
  execFileSync("git", ["remote", "add", "origin", "git@github.com:acme/portail-client.git"], { cwd: r.root });
  assert.deepEqual(suggestDestination(r.root), {
    tool: "GitHub Issues",
    target: "acme/portail-client",
    reason: "dépôt git origin",
  });
  await assert.rejects(r.p.tool("list_ready_tickets", {}), /acme\/portail-client/);
  // L'interface ne règle plus la destination : seul un agent l'enregistre.
  assert.equal((await r.p.call("/api/tickets/destination", { tool: "Linear", target: "PORTAIL" })).status, 404);
  const procedure = "1. Chercher le marqueur : `linear issue list --search <marqueur>`.\n2. Créer avec le label « métier ».";
  await r.p.tool("set_ticket_destination", {
    tool: "Linear",
    target: "Équipe PORTAIL",
    instructions: procedure,
    agent_tools: ["mcp__linear", "Bash(linear issue *)"],
  });
  const file = join(r.root, "arbitr.tickets.md");
  assert.equal(
    readFileSync(file, "utf8"),
    [
      "---",
      'outil: "Linear"',
      'cible: "Équipe PORTAIL"',
      'outils_agent: ["mcp__linear","Bash(linear issue *)"]',
      "---",
      "",
      "# Procédure d'export des tickets",
      "",
      procedure,
      "",
    ].join("\n"),
  );
  assert.equal(JSON.parse(readFileSync(join(r.root, "arbitr.config.json"), "utf8")).tickets, undefined);
  const expected = { tool: "Linear", target: "Équipe PORTAIL", agentTools: ["mcp__linear", "Bash(linear issue *)"], instructions: procedure };
  assert.deepEqual((await r.p.tool("list_ready_tickets", {})).destination, expected);
  assert.deepEqual((await r.state()).ticketDestination, expected);
  await assert.rejects(r.p.tool("set_ticket_destination", { tool: "Linear", target: "X", agent_tools: ["rm -rf"] }), /agent_tools/);
  // Modifiée à la main (ou par git) : relue immédiatement.
  writeFileSync(file, readFileSync(file, "utf8").replace("Équipe PORTAIL", "Équipe SUPPORT"));
  assert.equal((await r.p.tool("list_ready_tickets", {})).destination.target, "Équipe SUPPORT");
  // Sans outil ni cible : pas de destination.
  writeFileSync(file, "# Notes\n");
  assert.equal((await r.state()).ticketDestination, null);
});

test("export en un clic : fiche « Décidé », file, réservation, échec, relance, confirmation", async (t) => {
  const { exportTools } = await import("../cli/runner.mjs");
  const r = await setup(t);
  const post = async (path, body) => {
    const res = await r.p.call(path, body);
    return { status: res.status, body: await res.json() };
  };
  const a = await r.submit("Export CSV", "On prévoit un export CSV.");
  // Sans destination, pas de ticket.
  const early = await post("/api/review", { ...a, outcome: "ticket", maturity: "Décidé", scope: "Inclus" });
  assert.equal(early.status, 409);
  assert.match(early.body.error, /Destination des tickets/);
  await r.p.tool("set_ticket_destination", { tool: "GitHub Issues", target: "acme/portail-client" });
  await r.approve(a, { ticket: true, maturity: "Décidé", scope: "Inclus" });
  elapse(r.p.db);
  const b = await r.submit("Relance par mail", "Une relance part après 7 jours.");
  await r.approve(b, { maturity: "Réflexion" });
  // Une fiche en réflexion n'a pas de ticket ; décidée, elle en demande un.
  const fiche = (await r.state()).entries.find((e) => e.title === b.title);
  assert.equal((await post("/api/tickets/create", { entry: fiche.entry_id })).status, 409);
  assert.equal((await post("/api/tickets/link", { entry: fiche.entry_id, tool: "Jira", reference: "X-1" })).status, 409);
  const decide = (base_rev) =>
    post("/api/wiki/update", { entry: fiche.entry_id, base_rev, changes: { maturity: "Décidé", scope: "Inclus" } });
  assert.equal((await decide(fiche.entry_rev + 1)).status, 409);
  assert.equal((await decide(fiche.entry_rev)).status, 200);
  assert.equal((await post("/api/tickets/create", { entry: fiche.entry_id })).status, 200);
  const ticketOf = async (card) => (await r.state()).tickets.find((x) => x.title === card.title);
  const A = (await ticketOf(a)).id,
    B = (await ticketOf(b)).id;

  assert.deepEqual(exportTools({ tool: "GitHub Issues" }).length, 8);
  // Lecture du dépôt en plus : la procédure peut renvoyer à un modèle de ticket.
  assert.deepEqual(exportTools({ tool: "Linear", agentTools: ["mcp__linear"] }), ["Read", "Grep", "Glob", "mcp__linear"]);
  assert.deepEqual(exportTools({ tool: "Linear" }), []);
  await assert.rejects(
    r.p.tool("set_ticket_destination", { tool: "Linear", target: "ENG", agent_tools: ["Bash"] }),
    /agent_tools/,
  );

  // Demandés : proposés au runner, et à un agent interactif tant qu'ils ne sont pas réservés.
  assert.deepEqual((await r.p.tool("list_ready_tickets", {})).tickets.map((x) => x.id), [A, B]);
  const first = await r.p.tool("claim_next_job", { operation_id: "op-1", runner: "test" });
  assert.equal(first.job.id, A);
  assert.equal(first.job.marker, "Arbitr:" + A);
  assert.equal(first.destination.target, "acme/portail-client");
  const second = await r.p.tool("claim_next_job", { operation_id: "op-2", runner: "test" });
  assert.equal(second.job.id, B);
  assert.equal((await r.p.tool("claim_next_job", { operation_id: "op-3" })).job, null);
  let tickets = (await r.state()).tickets;
  assert.deepEqual(tickets.map((x) => x.status), ["claimed", "claimed"]);
  assert.deepEqual((await r.p.tool("list_ready_tickets", {})).tickets, []);

  // Échec : la demande reste, avec l'erreur, et n'est pas reprise seule.
  await r.p.tool("fail_job", { kind: "ticket", id: A, operation_id: "op-1", error: "Accès refusé." });
  tickets = (await r.state()).tickets;
  assert.equal(tickets[0].status, "ready");
  assert.equal(tickets[0].export_error, "Accès refusé.");
  assert.equal((await r.p.tool("claim_next_job", { operation_id: "op-4" })).job, null);
  // Relance.
  await post("/api/tickets/export", { id: A });
  assert.equal((await r.state()).tickets[0].export_error, null);
  const again = await r.p.tool("claim_next_job", { operation_id: "op-5" });
  assert.equal(again.job.id, A);

  // Confirmation par le runner : la fiche garde le lien.
  await r.p.tool("confirm_ticket_export", {
    id: B,
    operation_id: "op-2",
    tool: "GitHub Issues",
    reference: "#12",
    url: "https://github.com/acme/portail-client/issues/12",
  });
  const done = (await r.state()).tickets.find((x) => x.id === B);
  assert.equal(done.status, "exported");
  assert.equal(done.export_requested, null);
  assert.equal(JSON.parse((await r.state()).entries.find((e) => e.entry_id === fiche.entry_id).external_ticket).ref, "#12");
  // Un ticket créé ne repart pas, et la fiche n'en demande pas d'autre.
  assert.equal((await post("/api/tickets/export", { id: B })).status, 409);
  assert.equal((await post("/api/tickets/create", { entry: fiche.entry_id })).status, 409);
});

test("documents clés et commentaire IA", async (t) => {
  const r = await setup(t);
  const devis = "Devis V1\nLot 1 : export CSV des dossiers inclus.\nLot 2 : application mobile hors devis.";
  // Un document clé se dépose sans carte, et se redépose sans doublon.
  const doc = await r.p.tool("submit_proposals", {
    source: { title: "Devis signé", transcript: devis, key_document: true },
  });
  assert.equal(doc.count, 0);
  assert.equal((await r.p.tool("submit_proposals", { source: { title: "Devis signé", transcript: devis, key_document: true } })).source, doc.source);
  await assert.rejects(r.p.tool("submit_proposals", { source: { title: "Note", transcript: "x" } }));
  let s = await r.state();
  assert.deepEqual(s.sources.map((x) => [x.title, x.key_document]), [["Devis signé", 1]]);

  const fiche = await r.submit("Export CSV", "On prévoit un export CSV.");
  await r.approve(fiche);
  const entry = (await r.state()).entries[0];
  const card = await r.submit("Application mobile", "Le client veut une application mobile.");
  const call = async (path, body) => (await r.p.call(path, body)).status;

  assert.equal(await call("/api/ai/request", { id: card.id }), 200);
  const claim = await r.p.tool("claim_next_job", { operation_id: "ai-1", runner: "test" });
  assert.equal(claim.job.id, card.id);
  assert.deepEqual(claim.key_documents.map((d) => [d.title, d.text]), [["Devis signé", devis]]);
  assert.equal((await r.p.tool("claim_next_job", { operation_id: "ai-2" })).job, null);

  const review = await r.p.tool("report_ai_review", {
    id: card.id,
    operation_id: "ai-1",
    review: {
      recommendation: "À préciser",
      summary: "Hors devis : le lot 2 exclut l'application mobile.",
      wiki: [
        { id: entry.entry_id, relation: "Complète", note: "Même périmètre fonctionnel." },
        { id: "inventee", relation: "Confirme", note: "Fiche inexistante." },
      ],
      documents: [
        { id: doc.source, note: "Le devis exclut le mobile.", quote: "Lot 2 : application mobile hors devis." },
        { id: doc.source, note: "Citation inventée.", quote: "Le mobile est inclus." },
        { id: "autre", note: "Document inconnu.", quote: "" },
      ],
    },
  });
  assert.deepEqual(review.wiki.map((w) => [w.title, w.relation]), [["Export CSV", "Complète"]]);
  assert.deepEqual(review.documents.map((d) => [d.title, d.quote]), [
    ["Devis signé", "Lot 2 : application mobile hors devis."],
    ["Devis signé", ""],
  ]);
  s = await r.state();
  const done = s.proposals.find((x) => x.id === card.id);
  assert.equal(JSON.parse(done.ai_review).recommendation, "À préciser");
  assert.equal(r.p.db.get("SELECT 1 AS x FROM jobs WHERE kind='review' AND target=?", card.id), null);

  // Relance, puis échec.
  await call("/api/ai/request", { id: card.id });
  assert.equal(JSON.parse((await r.state()).proposals.find((x) => x.id === card.id).ai_review).recommendation, "À préciser");
  await r.p.tool("claim_next_job", { operation_id: "ai-3" });
  await r.p.tool("fail_job", { kind: "review", id: card.id, operation_id: "ai-3", error: "Agent indisponible." });
  assert.equal(r.p.db.get("SELECT error FROM jobs WHERE kind='review' AND target=?", card.id).error, "Agent indisponible.");
  assert.equal((await r.p.tool("claim_next_job", { operation_id: "ai-4" })).job, null);

  // Propriété retirée.
  assert.equal(await call("/api/sources/key", { source: doc.source, key_document: false }), 200);
  assert.equal((await r.state()).sources.find((x) => x.id === doc.source).key_document, 0);
});

test("analyses gardées par écrit dans la fiche : datées, partagées par git, la plus à jour l'emporte", async (t) => {
  const a = await setup(t);
  await a.approve(await a.submit("Export CSV", "On prévoit un export CSV."));
  await a.approve(await a.submit("Import", "On prévoit un import."));
  let [e, other] = (await a.state()).entries.sort((x, y) => x.title.localeCompare(y.title));
  await a.p.call("/api/checks/request", { id: e.id });
  await a.p.tool("report_code_check", { id: e.id, status: "Écart", comment: "Seul le format XLSX existe.\nVoir `src/export.js`." });
  await a.p.call("/api/ai/request", { id: e.id });
  await a.p.tool("claim_next_job", { operation_id: "ai-1", runner: "test" });
  await a.p.tool("report_ai_review", {
    id: e.id,
    operation_id: "ai-1",
    review: { recommendation: "Valider", summary: "Cohérent --> avec le wiki.", wiki: [{ id: other.entry_id, relation: "Complète", note: "Même flux." }], documents: [] },
  });
  await a.sync();
  const file = a.read("export-csv.md");
  assert.match(file, /\n## Analyses\n\n### Vérification du code\n\n\*\*Écart\*\* · \d\d\/\d\d\/\d{4} <!-- arbitr-analyse code date=\S+ -->\n\nSeul le format XLSX existe\.\nVoir `src\/export\.js`\.\n/);
  assert.match(file, /### Commentaire IA\n\n\*\*Valider\*\* · \d\d\/\d\d\/\d{4} <!-- arbitr-analyse ia date=\S+ data=\{.*\} -->\n\nCohérent --> avec le wiki\.\n\n- Complète : « Import » — Même flux\.\n/);
  assert.equal((file.match(/-->/g) || []).length, 3);
  assert.equal(await a.sync(), 0);

  // Un collègue clone : les analyses entrent dans sa base, sans retouche à arbitrer.
  const clone = repo();
  cpSync(a.dir, join(clone, "docs/arbitr"), { recursive: true });
  const b = await setup(t, clone);
  await b.sync();
  let mine = (await b.state()).entries.find((x) => x.title === "Export CSV");
  assert.equal(mine.code_status, "Écart");
  assert.equal(mine.code_comment, "Seul le format XLSX existe.\nVoir `src/export.js`.");
  assert.equal(mine.checked_at, e.checked_at ?? (await a.state()).entries.find((x) => x.id === e.id).checked_at);
  assert.deepEqual(JSON.parse(mine.ai_review).wiki.map((w) => w.title), ["Import"]);
  assert.equal(b.read("export-csv.md"), file);
  assert.equal((await b.state()).proposals.filter((x) => x.status === "pending").length, 0);
  assert.equal(await b.sync(), 0);

  // B modifie le contenu : les analyses restent, établies sur la révision 1.
  await b.p.call("/api/wiki/update", { entry: mine.entry_id, base_rev: 1, changes: { body: "Export CSV et XLSX." } });
  await b.sync();
  assert.match(b.read("export-csv.md"), /\*\*Écart\*\* · \S+ · sur la révision 1, modifiée depuis <!-- arbitr-analyse code date=\S+ rev=1 -->/);
  // A relance la vérification sur sa révision 1 : au pull, la révision 2 de B
  // l'emporte, mais le constat de A, plus récent sur la même révision, aussi.
  await a.p.call("/api/checks/request", { id: e.id });
  await a.p.tool("report_code_check", { id: e.id, status: "Partiellement", comment: "XLSX seulement." });
  writeFileSync(join(a.dir, "export-csv.md"), b.read("export-csv.md"));
  await a.sync();
  mine = (await a.state()).entries.find((x) => x.title === "Export CSV");
  assert.deepEqual([mine.entry_rev, mine.body, mine.code_status, mine.code_rev], [2, "Export CSV et XLSX.", "Partiellement", 1]);
  assert.match(a.read("export-csv.md"), /\*\*Partiellement\*\* · \S+ · sur la révision 1, modifiée depuis <!-- arbitr-analyse code date=\S+ rev=1 -->\n\nXLSX seulement\./);
  assert.equal(await a.sync(), 0);
  // Retour chez B : le constat de A remplace l'ancien.
  writeFileSync(join(b.dir, "export-csv.md"), a.read("export-csv.md"));
  await b.sync();
  assert.equal((await b.state()).entries.find((x) => x.title === "Export CSV").code_comment, "XLSX seulement.");
  assert.equal(await b.sync(), 0);
});

test("une base créée avant le schéma actuel est refusée avec un message clair", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { database } = await import("../server/db.js");
  const file = join(mkdtempSync(join(tmpdir(), "arbitr-")), "old.sqlite");
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE migrations(name TEXT PRIMARY KEY); INSERT INTO migrations VALUES('0001_imports.sql')");
  old.close();
  assert.throws(() => database(file), /version antérieure.*\.arbitr/s);
});

test("base supprimée pendant que le processus tourne : rouverte, jamais un fichier fantôme", async (t) => {
  const { database } = await import("../server/db.js");
  const dir = join(mkdtempSync(join(tmpdir(), "arbitr-")), ".arbitr");
  const file = join(dir, "arbitr.sqlite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir);
  let reopened = 0;
  const db = database(file, { onReopen: () => reopened++ });
  t.after(() => db.close());
  db.run("INSERT INTO local_settings(key,value) VALUES(?,?)", "a", "A");
  rmSync(dir, { recursive: true, force: true });
  // Un autre processus recrée la base : celui-ci doit écrire dans la nouvelle.
  db.run("INSERT INTO local_settings(key,value) VALUES(?,?)", "b", "B");
  assert.equal(reopened, 1);
  const other = database(file);
  assert.deepEqual(other.all("SELECT key FROM local_settings").map((r) => r.key), ["b"]);
  other.close();
});

test("requête SQL : autant d'arguments que de paramètres", async (t) => {
  const { database } = await import("../server/db.js");
  const db = database(":memory:");
  t.after(() => db.close());
  // node:sqlite lierait NULL au paramètre manquant.
  assert.throws(() => db.run("INSERT INTO local_settings(key,value) VALUES(?,?)", "a"), /2 paramètres attendus, 1 reçus/);
  assert.throws(() => db.get("SELECT 1 WHERE 1=?", 1, 2), /1 paramètres attendus, 2 reçus/);
  // Un « ? » dans une chaîne SQL n'est pas un paramètre.
  assert.equal(db.get("SELECT '?' AS q WHERE 1=?", 1).q, "?");
});

test("arbitr mcp transmet ses appels à l'interface déjà ouverte", async (t) => {
  const { spawn } = await import("node:child_process");
  const { once } = await import("node:events");
  const root = repo();
  await init(root, () => {});
  const port = 4800 + Math.floor(Math.random() * 500);
  const config = JSON.parse(readFileSync(join(root, "arbitr.config.json"), "utf8"));
  writeFileSync(join(root, "arbitr.config.json"), JSON.stringify({ ...config, port, agent: "aucun" }));
  const bin = new URL("../bin/arbitr.mjs", import.meta.url).pathname;
  const ui = spawn(process.execPath, [bin, "--no-open"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => ui.kill());
  let out = "";
  ui.stdout.on("data", (d) => (out += d));
  while (!out.includes("http://")) await once(ui.stdout, "data");

  // Le dossier .arbitr/ est recréé : l'interface rouvre la base, le MCP n'y touche pas.
  const agent = spawn(process.execPath, [bin, "mcp"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => agent.kill());
  let replies = "",
    logs = "";
  agent.stdout.on("data", (d) => (replies += d));
  agent.stderr.on("data", (d) => (logs += d));
  const ask = async (id, name, args) => {
    agent.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }) + "\n");
    while (!replies.includes('"id":' + id + ",")) await once(agent.stdout, "data");
    return JSON.parse(replies.split("\n").find((l) => l.includes('"id":' + id + ",")));
  };
  await ask(1, "read_wiki", {});
  rmSync(join(root, ".arbitr"), { recursive: true, force: true });
  const sent = await ask(2, "submit_proposals", {
    source: { title: "Réunion", transcript: "Clôture réservée au responsable." },
    points: [{ title: "Clôture", body: "Réservée au responsable.", category: "Règle métier", quote: "Clôture réservée au responsable." }],
  });
  assert.ok(!sent.result.isError, JSON.stringify(sent));
  const state = await (await fetch("http://127.0.0.1:" + port + "/api/state")).json();
  assert.deepEqual(state.proposals.map((x) => x.title), ["Clôture"]);
  assert.ok(existsSync(join(root, ".arbitr", "arbitr.sqlite")));
  assert.match(logs, /Interface ouverte : http:\/\/127\.0\.0\.1:/);
});

test("serveur MCP sans interface : appels traités dans son processus, sans démarrer l'interface", async (t) => {
  const { spawn } = await import("node:child_process");
  const { once } = await import("node:events");
  const root = repo();
  await init(root, () => {});
  const port = 5800 + Math.floor(Math.random() * 500);
  const config = JSON.parse(readFileSync(join(root, "arbitr.config.json"), "utf8"));
  writeFileSync(join(root, "arbitr.config.json"), JSON.stringify({ ...config, port, agent: "aucun", stakeholders: ["Client"] }));
  const bin = new URL("../bin/arbitr.mjs", import.meta.url).pathname;
  const agent = spawn(process.execPath, [bin, "mcp"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => agent.kill());
  let replies = "",
    logs = "";
  agent.stdout.on("data", (d) => (replies += d));
  agent.stderr.on("data", (d) => (logs += d));
  const ask = async (id, name, args) => {
    agent.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }) + "\n");
    while (!replies.includes('"id":' + id + ",")) await once(agent.stdout, "data");
    const out = JSON.parse(replies.split("\n").find((l) => l.includes('"id":' + id + ",")));
    assert.ok(!out.result.isError, JSON.stringify(out));
    return JSON.parse(out.result.content[0].text);
  };
  await ask(1, "open_questions", { questions: [{ question: "Qui clôture en son absence ?", context: "Absences.", asked_to: "Client" }] });
  // docs/arbitr est écrit avant la réponse.
  assert.match(readFileSync(join(root, "docs/arbitr/questions/README.md"), "utf8"), /Qui clôture en son absence/);
  // Personne n'écoute sur le port de l'interface.
  await assert.rejects(fetch("http://127.0.0.1:" + port + "/__arbitr"));
  assert.match(logs, /Interface fermée/);
  // Un fichier reçu par git est lu avant l'appel suivant.
  const [file] = readdirSync(join(root, "docs/arbitr/questions")).filter((f) => f !== "README.md");
  const path = join(root, "docs/arbitr/questions", file);
  writeFileSync(path, readFileSync(path, "utf8").replace("Qui clôture en son absence ?", "Qui clôture pendant les congés ?"));
  const questions = await ask(2, "list_questions", {});
  assert.deepEqual(questions.map((q) => q.question), ["Qui clôture pendant les congés ?"]);
});

test("docs/arbitr est à jour dès la réponse : interface, agent (MCP) et runner", async (t) => {
  const { serve } = await import("../cli/server.mjs");
  const root = repo();
  await init(root, () => {});
  const port = 5300 + Math.floor(Math.random() * 500);
  const config = JSON.parse(readFileSync(join(root, "arbitr.config.json"), "utf8"));
  writeFileSync(join(root, "arbitr.config.json"), JSON.stringify({ ...config, port, agent: "aucun", stakeholders: ["Client"] }));
  const p = openProject(root);
  const { url, close } = await serve(p, () => {});
  t.after(async () => {
    await close();
    p.db.close();
  });
  const dir = join(root, "docs/arbitr");
  const read = (file) => readFileSync(join(dir, file), "utf8");
  const post = async (path, body) => {
    const res = await fetch(url + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json();
    assert.equal(res.status, 200, JSON.stringify(out));
    return out;
  };
  const mcp = async (name, args) => {
    const out = await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
    assert.ok(!out.result.isError, JSON.stringify(out));
  };
  const state = async () => (await fetch(url + "/api/state")).json();

  await mcp("submit_proposals", {
    source: { title: "Atelier", transcript: "Seul le responsable clôture un dossier." },
    points: [{ title: "Clôture réservée", body: "Seul le responsable clôture un dossier.", category: "Règle métier", quote: "Seul le responsable clôture un dossier." }],
  });
  // Interface : la fiche est écrite avant la réponse.
  await post("/api/review", { ...(await state()).proposals[0], outcome: "wiki", maturity: "Décidé", scope: "Inclus" });
  assert.match(read("cloture-reservee.md"), /^ref: WIKI-1$/m);
  const fiche = (await state()).entries[0];
  // Agent : commentaire et question.
  await mcp("add_comment", { fiche: "WIKI-1", text: "Cohérent avec le code." });
  assert.match(read("cloture-reservee.md"), /Cohérent avec le code\./);
  await mcp("open_questions", { questions: [{ question: "Qui clôture en son absence ?", context: "Absences.", asked_to: "Client" }] });
  assert.match(read("questions/qui-cloture-en-son-absence.md"), /^ref: Q-1$/m);

  // Runner : ticket créé, puis question ouverte par l'analyse d'une réponse.
  await mcp("set_ticket_destination", { tool: "GitHub Issues", target: "acme/portail-client" });
  await post("/api/tickets/create", { entry: fiche.entry_id });
  const ticket = await p.tool("claim_next_job", { operation_id: "op-t", runner: "test" });
  await p.tool("confirm_ticket_export", { id: ticket.job.id, operation_id: "op-t", tool: "GitHub Issues", reference: "#7", url: "https://github.com/acme/portail-client/issues/7" });
  assert.match(read("cloture-reservee.md"), /#7/);
  const q = (await state()).questions[0];
  await post("/api/questions/answer", { id: q.id, rev: q.rev, answer: "Son adjoint, désigné par écrit." });
  assert.match(read("questions/qui-cloture-en-son-absence.md"), /Son adjoint/);
  const source = await p.tool("claim_next_job", { operation_id: "op-s", runner: "test" });
  await p.tool("report_source_analysis", {
    id: source.job.id,
    operation_id: "op-s",
    points: [],
    questions: [{ question: "Comment l'adjoint est-il désigné ?", context: "Désignation écrite.", asked_to: "Client", priority: "", quote: "Son adjoint, désigné par écrit." }],
  });
  assert.match(read("questions/comment-l-adjoint-est-il-designe.md"), /^ref: Q-2$/m);
  // Rien de plus à écrire.
  assert.equal(await syncWiki(p), 0);
});

test("en-tête remis en forme à la main : fichier réécrit sans retouche à arbitrer", async (t) => {
  const r = await setup(t);
  const card = await r.submit("Clôture", "Seul le responsable clôture.");
  await r.approve(card);
  await r.sync();
  const fiche = r.read("cloture.md");
  const handmade = fiche.replace('categorie: "Règle métier"', "categorie: Règle métier").replace('maturite: "Décidé"', "maturite: Décidé");
  assert.notEqual(handmade, fiche);
  writeFileSync(join(r.dir, "cloture.md"), handmade);
  await r.sync();
  assert.equal(r.read("cloture.md"), fiche);
  assert.deepEqual((await r.state()).proposals.filter((x) => x.status === "pending"), []);
  // Une vraie différence reste une retouche à arbitrer.
  writeFileSync(join(r.dir, "cloture.md"), handmade.replace('perimetre: "Inclus"', 'perimetre: "Évolution"'));
  await r.sync();
  const [edit] = (await r.state()).proposals.filter((x) => x.status === "pending");
  assert.deepEqual([edit.scope, edit.milestone], ["Évolution", "À préciser"]);
});

test("historique d'une fiche lu dans git ; ticket exporté écrit dans la fiche", async (t) => {
  const r = await setup(t);
  const git = (...args) => execFileSync("git", args, { cwd: r.root, encoding: "utf8" });
  git("init", "-q");
  const commit = (author) => {
    git("add", "-A");
    git("-c", "user.name=" + author, "-c", "user.email=test@example.org", "commit", "-q", "-m", "Wiki");
  };
  await r.p.tool("set_ticket_destination", { tool: "GitHub Issues", target: "acme/portail-client" });
  const card = await r.submit("Clôture d'un dossier", "Seul le responsable clôture.");
  await r.approve(card, { ticket: true, maturity: "Décidé", scope: "Inclus" });
  elapse(r.p.db);
  await r.sync();
  commit("Alice");
  const update = async (changes) => {
    const e = (await r.state()).entries[0];
    const res = await r.p.call("/api/wiki/update", { entry: e.entry_id, base_rev: e.entry_rev, changes });
    assert.equal(res.status, 200);
    await r.sync();
  };
  await update({ priority: "P1" });
  commit("Alice");
  // Révision 3 validée ici, jamais commitée ; un collègue committe la révision 4.
  await update({ priority: "P2" });
  const file = "cloture-d-un-dossier.md";
  writeFileSync(
    join(r.dir, file),
    r.read(file).replace("revision: 3", "revision: 4").replace("Clôture d'un dossier.", "Seul le responsable clôture un dossier."),
  );
  commit("Bob");
  await r.sync();
  const entry = (await r.state()).entries[0];
  assert.equal(entry.entry_rev, 4);
  const history = async () => (await r.p.call("/api/wiki/history?entry=" + entry.entry_id)).json();
  let h = await history();
  assert.equal(h.git, true);
  assert.deepEqual(
    h.revisions.map((v) => [v.rev, v.committed, v.author ?? null, v.origin]),
    [
      [4, true, "Bob", "repo"],
      [3, false, null, "direct"],
      [2, true, "Alice", "direct"],
      [1, true, "Alice", "arbitrage"],
    ],
  );
  assert.equal(h.revisions[0].body, "Seul le responsable clôture un dossier.");

  // Ticket créé : sa référence est écrite dans la fiche, sans nouvelle révision.
  const [ticket] = (await r.state()).tickets;
  await r.p.tool("claim_ticket_export", { id: ticket.id, operation_id: "op-1" });
  await r.p.tool("confirm_ticket_export", {
    id: ticket.id,
    operation_id: "op-1",
    tool: "GitHub Issues",
    reference: "#12",
    url: "https://github.com/acme/portail-client/issues/12",
  });
  await r.sync();
  assert.match(r.read(file), /^revision: 4$/m);
  assert.match(r.read(file), /^ticket: \{"outil":"GitHub Issues","reference":"#12","lien":"https:\/\/github.com\/acme\/portail-client\/issues\/12","date":"[^"]+"\}$/m);
  assert.equal(await r.sync(), 0);
  assert.equal((await r.state()).proposals.filter((x) => x.status === "pending").length, 0);

  // Ticket plus récent reçu par git : adopté ; plus ancien : la fiche garde le sien.
  const withTicket = (ref, date) =>
    writeFileSync(
      join(r.dir, file),
      r.read(file).replace(/^ticket: .*$/m, "ticket: " + JSON.stringify({ outil: "GitHub Issues", reference: ref, lien: "", date })),
    );
  withTicket("#15", "2999-01-01T00:00:00.000Z");
  await r.sync();
  assert.equal(JSON.parse((await r.state()).entries[0].external_ticket).ref, "#15");
  assert.match(r.read(file), /"reference":"#15"/);
  withTicket("#9", "2000-01-01T00:00:00.000Z");
  await r.sync();
  assert.equal(JSON.parse((await r.state()).entries[0].external_ticket).ref, "#15");
  assert.match(r.read(file), /"reference":"#15"/);
  assert.equal((await r.state()).proposals.filter((x) => x.status === "pending").length, 0);
});

test("ticket lié modifié ou retiré : écrit dans la fiche, partagé par git", async (t) => {
  const a = await setup(t);
  await a.approve(await a.submit("Export PDF", "Export PDF des dossiers."));
  const entry = (await a.state()).entries[0].entry_id;
  const post = async (r, path, body, status = 200) => {
    const res = await r.p.call(path, body);
    assert.equal(res.status, status, JSON.stringify(await res.json()));
  };
  const ticket = async (r) => (await r.state()).entries[0].external_ticket;
  // Sans ticket lié : rien à modifier ni à retirer.
  await post(a, "/api/tickets/edit", { entry, tool: "Jira", reference: "X-1" }, 409);
  await post(a, "/api/tickets/unlink", { entry }, 409);
  await post(a, "/api/tickets/link", { entry, tool: "Jira", reference: "X-1" });
  await post(a, "/api/tickets/edit", { entry, tool: "Jira", reference: "X-2", url: "javascript:alert(1)" }, 400);
  await post(a, "/api/tickets/edit", { entry, tool: "Jira", reference: "X-2", url: "https://jira.acme.fr/browse/X-2" });
  assert.deepEqual(
    [JSON.parse(await ticket(a)).ref, (await a.state()).tickets.map((x) => x.external_ref)],
    ["X-2", ["X-2"]],
  );
  await a.sync();
  assert.match(a.read("export-pdf.md"), /^ticket: \{"outil":"Jira","reference":"X-2","lien":"https:\/\/jira\.acme\.fr\/browse\/X-2","date":"[^"]+"\}$/m);
  // Un collègue reçoit la fiche avec son ticket.
  const clone = repo();
  cpSync(a.dir, join(clone, "docs/arbitr"), { recursive: true });
  const b = await setup(t, clone);
  await b.sync();
  assert.equal(JSON.parse(await ticket(b)).ref, "X-2");

  // Retiré : la fiche n'a plus de ticket, le retrait daté reste dans le fichier.
  await post(a, "/api/tickets/unlink", { entry });
  assert.equal(await ticket(a), null);
  await a.sync();
  assert.match(a.read("export-pdf.md"), /^ticket: \{"retire":true,"date":"[^"]+"\}$/m);
  assert.equal(await a.sync(), 0);
  // Reçu par git, le retrait l'emporte sur le ticket plus ancien.
  cpSync(a.dir, b.dir, { recursive: true });
  await b.sync();
  assert.equal(await ticket(b), null);
  assert.equal(await b.sync(), 0);
  // Un autre ticket se lie ensuite, et l'emporte à son tour.
  await post(b, "/api/tickets/link", { entry, tool: "Jira", reference: "X-3" });
  await b.sync();
  cpSync(b.dir, a.dir, { recursive: true });
  await a.sync();
  assert.equal(JSON.parse(await ticket(a)).ref, "X-3");
});

test("suppression : fiche archivée et question sans suite, retirées de la base et du dépôt", async (t) => {
  const a = await setup(t);
  await a.approve(await a.submit("Export PDF", "Export PDF des dossiers."));
  await a.approve(await a.submit("Relance", "Relance après 7 jours."));
  const post = async (path, body) => {
    const res = await a.p.call(path, body);
    return { status: res.status, body: await res.json() };
  };
  let e = (await a.state()).entries.find((x) => x.title === "Export PDF");
  const asked = (await post("/api/questions/open", { title: "Quel format ?", entry: e.entry_id })).body.id;
  const other = (await post("/api/questions/open", { title: "Quel délai ?" })).body.id;
  await a.p.tool("add_comment", { fiche: "WIKI-1", text: "Voir @WIKI-2." });
  await a.p.tool("submit_proposals", {
    source: { title: "Atelier", transcript: "Export PDF des dossiers." },
    points: [{ title: "Export PDF mensuel", body: "Mensuel.", category: "Règle métier", quote: "Export PDF des dossiers.", target: "WIKI-1", base_rev: 1 }],
  });
  await a.sync();
  const exported = a.read("export-pdf.md");
  const questionFile = (title) => readdirSync(join(a.dir, "questions")).find((f) => a.read("questions/" + f).includes("# " + title));

  // Fiche en vigueur, ou révision dépassée : refusée.
  assert.equal((await post("/api/wiki/delete", { entry: e.entry_id, base_rev: 1 })).status, 409);
  await post("/api/wiki/archive", { entry: e.entry_id, base_rev: 1, archived: true });
  assert.equal((await post("/api/wiki/delete", { entry: e.entry_id, base_rev: 1 })).status, 409);
  assert.equal((await post("/api/wiki/delete", { entry: e.entry_id, base_rev: 2 })).status, 200);
  assert.equal((await post("/api/wiki/delete", { entry: e.entry_id, base_rev: 2 })).status, 404);

  // Ses versions, sa mise à jour écartée et ses commentaires disparaissent ; sa
  // question reste, sans fiche ; l'autre fiche garde son numéro.
  let s = await a.state();
  assert.deepEqual(s.entries.map((x) => [x.ref, x.title]), [[2, "Relance"]]);
  assert.deepEqual(s.proposals.filter((x) => x.title.startsWith("Export PDF")), []);
  assert.deepEqual(s.comments, []);
  assert.equal(s.questions.find((q) => q.id === asked).entry, null);
  await a.sync();
  assert.ok(!a.files().includes("export-pdf.md"));
  assert.doesNotMatch(a.read("README.md"), /Export PDF/);
  assert.doesNotMatch(a.read("questions/" + questionFile("Quel format ?")), /WIKI-1/);
  assert.equal(await a.sync(), 0);
  // Le fichier revient (branche, git) : retiré à nouveau, pas relu.
  writeFileSync(join(a.dir, "export-pdf.md"), exported);
  await a.sync();
  assert.ok(!a.files().includes("export-pdf.md"));
  assert.equal((await a.state()).entries.length, 1);

  // Question : seulement classée sans suite.
  let q = (await a.state()).questions.find((x) => x.id === other);
  assert.equal((await post("/api/questions/delete", { id: q.id, rev: q.rev })).status, 409);
  await post("/api/questions/status", { id: q.id, rev: q.rev, status: "dropped" });
  q = (await a.state()).questions.find((x) => x.id === other);
  assert.equal((await post("/api/questions/delete", { id: q.id, rev: q.rev - 1 })).status, 409);
  await a.sync();
  const file = questionFile("Quel délai ?"),
    text = a.read("questions/" + file);
  assert.equal((await post("/api/questions/delete", { id: q.id, rev: q.rev })).status, 200);
  assert.deepEqual((await a.state()).questions.map((x) => x.id), [asked]);
  await a.sync();
  assert.ok(!existsSync(join(a.dir, "questions", file)));
  writeFileSync(join(a.dir, "questions", file), text);
  await a.sync();
  assert.ok(!existsSync(join(a.dir, "questions", file)));
  assert.equal((await a.state()).questions.length, 1);
  assert.equal(await a.sync(), 0);
});
