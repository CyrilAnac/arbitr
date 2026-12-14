// Tickets : demande depuis une fiche « Décidé », export par le runner ou un agent.
import { decided, wikiRef } from "../shared/model.js";
import { threadOf } from "./comments.js";
import { first, id, now, Problem, project, requireThat, rows, sql, str, stringTool } from "./core.js";
import { runnerSeen } from "./runner.js";

// Un ticket se crée depuis une fiche « Décidé » : il part aussitôt vers la
// destination du projet (export par le runner ou par un agent), puis la fiche
// garde son lien (entries.external_ticket). Son contenu est la version
// courante de la fiche, puis, une fois exporté, la version envoyée.
const ticketProposal =
  "COALESCE(CASE WHEN t.exported_at IS NOT NULL THEN t.proposal END,(SELECT e.proposal FROM entries e WHERE e.id=t.entry),t.proposal)";
const currentProposal =
  "COALESCE((SELECT e.proposal FROM entries e WHERE e.id=ticket_exports.entry),ticket_exports.proposal)";
// Une fiche sans ticket, ni lié ni en cours d'export.
const ticketFree = (entry) =>
  `NOT EXISTS(SELECT 1 FROM entries WHERE id=${entry} AND external_ticket IS NOT NULL)
  AND NOT EXISTS(SELECT 1 FROM ticket_exports WHERE entry=${entry} AND exported_at IS NULL)`;
export async function ticketAllowed(db, p, maturity, entry, env) {
  requireThat(maturity === decided, "Un ticket se crée depuis une fiche « " + decided + " ».", 409);
  requireDestination(env);
  if (entry)
    requireThat(
      await first(db, `SELECT 1 AS ok WHERE ${ticketFree("?")}`, entry, entry),
      "Cette fiche a déjà un ticket.",
      409,
    );
}
// Ticket demandé pour une fiche, si elle est bien à la version attendue et
// n'en a pas déjà un (sans effet sinon).
export const newTicket = (db, p, entry, proposal, time) =>
  sql(
    db,
    `INSERT INTO ticket_exports(id,project,entry,proposal,created,export_requested)
    SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=? AND project=?)
    AND ${ticketFree("?")}`,
    id(),
    p,
    entry,
    proposal,
    time,
    time,
    entry,
    proposal,
    p,
    entry,
    entry,
  );
// onlyOpen : tickets demandés, pas encore exportés ni réservés.
export function ticketRows(db, projectId, onlyOpen = false) {
  const filter = onlyOpen ? " AND t.exported_at IS NULL AND (t.claim IS NULL OR t.expires<=?)" : "";
  const time = now();
  return rows(
    db,
    `SELECT t.id,t.project,t.entry AS entry_id,e.rev AS entry_rev,e.ref,t.created,
    p.title,p.body,p.category,p.delivery,p.scope,p.maturity,p.priority,p.stakeholders,p.tags,
    ${threadOf("p", "t.entry")} AS comments,p.rev,p.source,p.decided_at,
    s.title AS source_title,s.url AS source_url,p.quote,t.exported_at,t.external_tool,t.external_ref,t.external_url,
    t.export_requested,t.export_error,
    CASE WHEN t.exported_at IS NOT NULL THEN 'exported' WHEN t.expires>? THEN 'claimed' ELSE 'ready' END AS status
    FROM ticket_exports t JOIN proposals p ON p.id=${ticketProposal} JOIN sources s ON s.id=p.source
    LEFT JOIN entries e ON e.id=t.entry
    WHERE t.project=?` +
      filter +
      " ORDER BY t.rowid",
    time,
    projectId,
    ...(onlyOpen ? [time] : []),
  );
}
// Destination des tickets : arbitr.config.json, lu et écrit par le CLI (env.TICKETS).
export const ticketDestination = (env) => env.TICKETS?.get() ?? null;
export async function setTicketDestination(db, a, env = {}) {
  await project(db, a.project);
  const destination = {
    tool: str(a.tool, "outil", 120),
    target: str(a.target, "cible", 500),
  };
  if (a.instructions) destination.instructions = str(a.instructions, "consignes", 4000);
  if (a.agent_tools !== undefined) {
    requireThat(
      Array.isArray(a.agent_tools) &&
        a.agent_tools.every((t) => typeof t === "string" && /^mcp__[\w-]+(__[\w*-]+)?$|^Bash\([^()]+\)$/.test(t)),
      "agent_tools : outils MCP (mcp__serveur ou mcp__serveur__outil) ou commandes Bash(…) attendus.",
    );
    if (a.agent_tools.length) destination.agentTools = a.agent_tools;
  }
  requireThat(env.TICKETS, "Destination des tickets non modifiable ici.", 500);
  await env.TICKETS.set(destination);
  return destination;
}
export function requireDestination(env) {
  const destination = ticketDestination(env);
  if (destination) return destination;
  const hint = env.TICKETS?.suggest?.();
  throw new Problem(
    409,
    "Destination des tickets non configurée. Demande à l'utilisateur où envoyer les tickets (outil, cible, consignes éventuelles), vérifie que tu as accès à cette destination, puis enregistre-la avec set_ticket_destination." +
      (hint
        ? " Suggestion à confirmer avec l'utilisateur : " + hint.tool + ", " + hint.target + " (" + hint.reason + ")."
        : ""),
  );
}
export async function claimTicket(db, a) {
  const key = str(a.operation_id, "operation_id", 160),
    time = now(),
    until = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const result = await sql(
    db,
    `UPDATE ticket_exports SET claim=?,expires=?,proposal=${currentProposal} WHERE project=? AND id=?
      AND exported_at IS NULL AND (claim IS NULL OR claim=? OR expires<=?)`,
    key,
    until,
    a.project,
    a.id,
    key,
    time,
  ).run();
  requireThat(result.changes === 1, "Ticket déjà exporté, réservé ou indisponible.", 409);
  return {
    id: a.id,
    operation_id: key,
    expires: until,
    marker: "Arbitr:" + a.id,
  };
}
function ticketUrl(value) {
  const url = value ? str(value, "URL externe", 2000) : "";
  if (url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {}
    requireThat(parsed && ["http:", "https:"].includes(parsed.protocol), "URL de ticket invalide.");
  }
  return url;
}
export async function confirmTicket(db, a) {
  const key = str(a.operation_id, "operation_id", 160),
    tool = str(a.tool, "outil", 160),
    ref = str(a.reference, "référence externe", 400);
  const url = ticketUrl(a.url);
  const result = await sql(
    db,
    `UPDATE ticket_exports SET external_tool=?,external_ref=?,external_url=?,exported_at=?,expires=NULL,export_requested=NULL,export_error=NULL
      WHERE project=? AND id=? AND claim=? AND exported_at IS NULL`,
    tool,
    ref,
    url,
    now(),
    a.project,
    a.id,
    key,
  ).run();
  if (result.changes)
    await sql(
      db,
      `UPDATE entries SET external_ticket=(SELECT json_object('tool',external_tool,'ref',external_ref,'url',external_url,'at',exported_at)
      FROM ticket_exports WHERE id=?) WHERE id=(SELECT entry FROM ticket_exports WHERE id=?) AND project=?`,
      a.id,
      a.id,
      a.project,
    ).run();
  if (!result.changes) {
    const row = await first(
      db,
      "SELECT * FROM ticket_exports WHERE project=? AND id=?",
      a.project,
      a.id,
    );
    requireThat(
      row?.exported_at &&
        row.external_tool === tool &&
        row.external_ref === ref &&
        row.external_url === url,
      "Réservation ou référence en conflit.",
      409,
    );
  }
  return { id: a.id, status: "exported", tool, reference: ref, url };
}
// Ticket créé depuis une fiche du wiki : export demandé aussitôt.
export async function createTicket(db, p, b, env) {
  const entry = await first(
    db,
    "SELECT e.id,e.proposal,p.maturity,p.archived_at FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.project=? AND e.wiki=1",
    str(b.entry, "fiche", 250),
    p,
  );
  requireThat(entry, "Fiche introuvable.", 404);
  requireThat(!entry.archived_at, "Fiche archivée : pas de ticket.", 409);
  await ticketAllowed(db, p, entry.maturity, entry.id, env);
  const result = await newTicket(db, p, entry.id, entry.proposal, now()).run();
  requireThat(result.changes === 1, "Cette fiche a déjà un ticket.", 409);
  return { entry: entry.id };
}
// Ticket créé à la main dans l'outil : la fiche garde son lien.
export async function linkTicket(db, p, b) {
  const entry = await first(
    db,
    "SELECT e.id,e.proposal,p.maturity,p.archived_at FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.project=? AND e.wiki=1",
    str(b.entry, "fiche", 250),
    p,
  );
  requireThat(entry, "Fiche introuvable.", 404);
  requireThat(!entry.archived_at, "Fiche archivée : pas de ticket.", 409);
  requireThat(entry.maturity === decided, "Un ticket se lie à une fiche « " + decided + " ».", 409);
  const tool = str(b.tool, "outil", 160),
    ref = str(b.reference, "référence du ticket", 400),
    url = ticketUrl(b.url),
    time = now(),
    ticket = id();
  // Une demande d'export en échec ou en attente est remplacée par ce lien.
  const [, inserted] = await db.batch([
    sql(
      db,
      "DELETE FROM ticket_exports WHERE entry=? AND project=? AND exported_at IS NULL AND (claim IS NULL OR expires<=?)",
      entry.id,
      p,
      time,
    ),
    sql(
      db,
      `INSERT INTO ticket_exports(id,project,entry,proposal,created,exported_at,external_tool,external_ref,external_url)
      SELECT ?,?,?,?,?,?,?,?,? WHERE ${ticketFree("?")}`,
      ticket,
      p,
      entry.id,
      entry.proposal,
      time,
      time,
      tool,
      ref,
      url,
      entry.id,
      entry.id,
    ),
    sql(
      db,
      `UPDATE entries SET external_ticket=json_object('tool',?,'ref',?,'url',?,'at',?)
      WHERE id=? AND EXISTS(SELECT 1 FROM ticket_exports WHERE id=?)`,
      tool,
      ref,
      url,
      time,
      entry.id,
      ticket,
    ),
  ]);
  requireThat(inserted.changes === 1, "Cette fiche a déjà un ticket ou un export en cours.", 409);
  return { entry: entry.id, tool, reference: ref, url };
}
// Demande d'export abandonnée (en attente ou en échec) : la fiche reste sans ticket.
export async function removeTicket(db, p, b) {
  const result = await sql(
    db,
    `DELETE FROM ticket_exports WHERE id=? AND project=? AND exported_at IS NULL AND (claim IS NULL OR expires<=?)`,
    str(b.id, "ticket", 250),
    p,
    now(),
  ).run();
  requireThat(result.changes === 1, "Ticket introuvable, exporté ou en cours d'export.", 409);
  return { id: b.id };
}
export async function requestExport(db, a, env) {
  await project(db, a.project);
  requireDestination(env);
  const ticket = str(a.id, "ticket", 250),
    time = now();
  const r = await sql(
    db,
    `UPDATE ticket_exports SET export_requested=?,export_error=NULL WHERE project=? AND id=?
    AND exported_at IS NULL AND (claim IS NULL OR expires<=?)`,
    time,
    a.project,
    ticket,
    time,
  ).run();
  requireThat(r.changes === 1, "Ticket déjà exporté, réservé ou indisponible.", 409);
  return { id: ticket };
}
export async function claimNextExport(db, a, env) {
  const p = str(a.project, "projet", 250),
    key = str(a.operation_id, "operation_id", 160);
  await project(db, p);
  await runnerSeen(db, p, a.runner);
  const time = now();
  const candidates = await rows(
    db,
    `SELECT id FROM ticket_exports WHERE project=? AND export_requested IS NOT NULL
    AND export_error IS NULL AND exported_at IS NULL
    AND (claim IS NULL OR expires<=?) ORDER BY export_requested,rowid LIMIT 5`,
    p,
    time,
  );
  for (const { id: ticket } of candidates) {
    const destination = ticketDestination(env);
    if (!destination) {
      await sql(
        db,
        "UPDATE ticket_exports SET export_error=? WHERE id=? AND project=?",
        "Destination des tickets non configurée.",
        ticket,
        p,
      ).run();
      continue;
    }
    try {
      const claim = await claimTicket(db, { project: p, id: ticket, operation_id: key });
      const [job] = (await ticketRows(db, p)).filter((t) => t.id === ticket);
      return { job: { ...job, marker: claim.marker }, destination, operation_id: key };
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
    }
  }
  return { job: null };
}
export async function failExport(db, a) {
  const result = await sql(
    db,
    `UPDATE ticket_exports SET export_error=?,claim=NULL,expires=NULL WHERE project=? AND id=? AND claim=?
    AND exported_at IS NULL`,
    str(a.error, "erreur", 4000),
    a.project,
    str(a.id, "ticket", 250),
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(result.changes === 1, "Export repris ailleurs.", 409);
  return { id: a.id };
}
// Outils MCP des agents : définition et appel. a.project : le projet du dépôt.
export const tools = [
  {
    ...stringTool(
      "list_ready_tickets",
      "Lister la destination des tickets et les tickets demandés depuis arbitr, pas encore créés, avec contenu, commentaires de la fiche, propriétés et extrait source.",
      [],
    ),
    run: async (db, a, env) => {
      await project(db, a.project);
      return {
        destination: requireDestination(env),
        tickets: (await ticketRows(db, a.project, true)).map((t) => ({ ...t, ref: wikiRef(t.ref) || undefined })),
      };
    },
  },
  {
    name: "set_ticket_destination",
    description:
      "Enregistrer où envoyer les tickets du projet, après accord de l'utilisateur. La destination est partagée par toute l'équipe.",
    inputSchema: {
      type: "object",
      properties: {
        tool: { type: "string", description: "Outil de tickets, ex. GitHub Issues, Linear, Jira." },
        target: { type: "string", description: "Où créer les tickets dans cet outil : dépôt, équipe, projet ou tableau." },
        instructions: { type: "string", description: "Conventions à respecter : labels, modèle, assignation…" },
        agent_tools: {
          type: "array",
          items: { type: "string" },
          description:
            "Pour l'export en un clic : outils que l'agent lancé par arbitr peut utiliser pour lire et créer des tickets, ex. mcp__linear ou Bash(jira issue create *). Inutile pour GitHub Issues et GitLab Issues.",
        },
      },
      required: ["tool", "target"],
    },
    run: setTicketDestination,
  },
  {
    ...stringTool(
      "claim_ticket_export",
      "Réserver un ticket pendant 15 minutes. Générer un operation_id unique et le conserver pour la confirmation.",
      ["id", "operation_id"],
    ),
    run: (db, a, env) => {
      requireDestination(env);
      return claimTicket(db, a);
    },
  },
  {
    ...stringTool(
      "confirm_ticket_export",
      "Confirmer une création externe réussie avec son outil et sa référence.",
      ["id", "operation_id", "tool", "reference", "url"],
      ["url"],
    ),
    run: confirmTicket,
  },
];
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  claim_next_ticket_export: claimNextExport,
  fail_ticket_export: failExport,
};
// Routes POST de l'interface : (db, projet, corps, env).
export const routes = {
  "/api/tickets/create": createTicket,
  "/api/tickets/link": linkTicket,
  "/api/tickets/remove": removeTicket,
  "/api/tickets/destination": (db, p, b, env) => setTicketDestination(db, { ...b, project: p }, env),
  "/api/tickets/export": (db, p, b, env) => requestExport(db, { ...b, project: p }, env),
};
