// Tickets : demande depuis une fiche « Décidé », export par le runner ou un agent.
import { decided, isEvolution, wikiRef } from "../shared/model.js";
import { threadOf } from "./comments.js";
import { first, id, now, Problem, requireThat, rows, sql, str, stringTool } from "./core.js";
import { heldBy, jobKind, notRunning } from "./jobs.js";

// Un ticket se crée depuis une fiche « Décidé » : il part aussitôt vers la
// destination du projet (export par le runner ou par un agent), puis la fiche
// garde son lien (entries.external_ticket). Son contenu est la version
// courante de la fiche, puis, une fois exporté, la version envoyée.
const ticketProposal =
  "COALESCE(CASE WHEN t.exported_at IS NOT NULL THEN t.proposal END,(SELECT e.proposal FROM entries e WHERE e.id=t.entry),t.proposal)";
const currentProposal =
  "COALESCE((SELECT e.proposal FROM entries e WHERE e.id=ticket_exports.entry),ticket_exports.proposal)";
// Ticket lié à la fiche (entries.external_ticket : { tool, ref, url, at }, ou
// { removed, at } une fois retiré, pour que le retrait l'emporte entre postes).
export const linkedTicket = (column) => `json_extract(${column},'$.ref') IS NOT NULL`;
// Une fiche sans ticket, ni lié ni en cours d'export.
const ticketFree = (entry) =>
  `NOT EXISTS(SELECT 1 FROM entries WHERE id=${entry} AND ${linkedTicket("external_ticket")})
  AND NOT EXISTS(SELECT 1 FROM ticket_exports WHERE entry=${entry} AND exported_at IS NULL)`;
// fiche : propriétés de la fiche (maturity, scope). Une évolution n'est pas
// facturée : pas de ticket tant qu'elle n'est pas incluse au périmètre.
export async function ticketAllowed(db, fiche, entry, env) {
  requireThat(fiche.maturity === decided, "Un ticket se crée depuis une fiche « " + decided + " ».", 409);
  requireThat(!isEvolution(fiche), "Évolution : pas de ticket tant qu'elle n'est pas incluse au périmètre.", 409);
  requireDestination(env);
  if (entry)
    requireThat(
      await first(db, `SELECT 1 AS ok WHERE ${ticketFree("?")}`, entry, entry),
      "Cette fiche a déjà un ticket.",
      409,
    );
}
// Ticket demandé pour une fiche, si elle est bien à la version attendue et
// n'en a pas déjà un (sans effet sinon). Son export est un travail du runner
// (déclencheur jobs_ticket_new).
export const newTicket = (db, entry, proposal, time) =>
  sql(
    db,
    `INSERT INTO ticket_exports(id,entry,proposal,created)
    SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=?)
    AND ${ticketFree("?")}`,
    id(),
    entry,
    proposal,
    time,
    entry,
    proposal,
    entry,
    entry,
  );
// onlyOpen : tickets demandés, pas encore exportés ni réservés.
export function ticketRows(db, onlyOpen = false) {
  // Ticket demandé en tranchant une carte : disponible après le délai d'annulation.
  const filter = onlyOpen ? " WHERE t.exported_at IS NULL AND NOT COALESCE(j.claim_until>?,0) AND COALESCE(j.requested<=?,1)" : "";
  const time = now();
  return rows(
    db,
    `SELECT t.id,t.entry AS entry_id,e.rev AS entry_rev,e.ref,t.created,
    p.title,p.body,p.category,p.delivery,p.scope,p.maturity,p.priority,p.stakeholders,p.tags,
    ${threadOf("p", "t.entry")} AS comments,p.rev,p.source,p.decided_at,
    s.title AS source_title,s.url AS source_url,p.quote,t.exported_at,t.external_tool,t.external_ref,t.external_url,
    j.requested AS export_requested,j.error AS export_error,
    CASE WHEN t.exported_at IS NOT NULL THEN 'exported' WHEN j.claim_until>? THEN 'claimed' ELSE 'ready' END AS status
    FROM ticket_exports t JOIN proposals p ON p.id=${ticketProposal} JOIN sources s ON s.id=p.source
    LEFT JOIN entries e ON e.id=t.entry LEFT JOIN jobs j ON j.kind='ticket' AND j.target=t.id` +
      filter +
      " ORDER BY t.rowid",
    time,
    ...(onlyOpen ? [time, time] : []),
  );
}
// Destination des tickets et procédure d'export : arbitr.tickets.md, lu et
// écrit par le CLI (env.TICKETS). Seul un agent l'enregistre, après avoir
// vérifié son accès ; le runner suit la procédure pour chaque ticket.
export const ticketDestination = (env) => env.TICKETS?.get() ?? null;
export const procedureMax = 20000;
export async function setTicketDestination(db, a, env = {}) {
  const destination = {
    tool: str(a.tool, "outil", 120),
    target: str(a.target, "cible", 500),
  };
  if (a.instructions) destination.instructions = str(a.instructions, "procédure", procedureMax);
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
    "Destination des tickets non configurée. Demande à l'utilisateur où envoyer les tickets (outil, cible, conventions), vérifie ton accès à cette destination, puis enregistre-la avec set_ticket_destination, avec la procédure d'export que suivra arbitr pour les prochains tickets." +
      (hint
        ? " Suggestion à confirmer avec l'utilisateur : " + hint.tool + ", " + hint.target + " (" + hint.reason + ")."
        : ""),
  );
}
// Réservation d'un ticket par un agent (claim_ticket_export) ou le runner :
// une erreur précédente est effacée. Le ticket part avec la version courante
// de la fiche.
export async function claimTicket(db, a) {
  const key = str(a.operation_id, "operation_id", 160),
    ticket = str(a.id, "ticket", 250),
    time = now(),
    until = new Date(Date.now() + ticketLease).toISOString();
  const result = await sql(
    db,
    `UPDATE jobs SET claim=?,claim_until=?,error=NULL WHERE kind='ticket' AND target=?
    AND (claim IS NULL OR claim=? OR claim_until<=?) AND requested<=?
    AND EXISTS(SELECT 1 FROM ticket_exports WHERE id=? AND exported_at IS NULL)`,
    key,
    until,
    ticket,
    key,
    time,
    time,
    ticket,
  ).run();
  requireThat(result.changes === 1, "Ticket déjà exporté, réservé ou indisponible.", 409);
  await sql(db, `UPDATE ticket_exports SET proposal=${currentProposal} WHERE id=?`, ticket).run();
  return {
    id: ticket,
    operation_id: key,
    expires: until,
    marker: "Arbitr:" + ticket,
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
    ref = str(a.reference, "référence externe", 400),
    time = now();
  const url = ticketUrl(a.url);
  const [held, ...heldArgs] = heldBy("ticket", "ticket_exports.id", key, time);
  const result = await sql(
    db,
    `UPDATE ticket_exports SET external_tool=?,external_ref=?,external_url=?,exported_at=?
      WHERE id=? AND exported_at IS NULL AND ${held}`,
    tool,
    ref,
    url,
    time,
    a.id,
    ...heldArgs,
  ).run();
  if (result.changes)
    await sql(
      db,
      `UPDATE entries SET external_ticket=(SELECT json_object('tool',external_tool,'ref',external_ref,'url',external_url,'at',exported_at)
      FROM ticket_exports WHERE id=?) WHERE id=(SELECT entry FROM ticket_exports WHERE id=?)`,
      a.id,
      a.id,
    ).run();
  if (!result.changes) {
    const row = await first(
      db,
      "SELECT * FROM ticket_exports WHERE id=?",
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
export async function createTicket(db, b, env) {
  const entry = await first(
    db,
    "SELECT e.id,e.proposal,p.maturity,p.scope,p.archived_at FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.wiki=1",
    str(b.entry, "fiche", 250),
  );
  requireThat(entry, "Fiche introuvable.", 404);
  requireThat(!entry.archived_at, "Fiche archivée : pas de ticket.", 409);
  await ticketAllowed(db, entry, entry.id, env);
  const result = await newTicket(db, entry.id, entry.proposal, now()).run();
  requireThat(result.changes === 1, "Cette fiche a déjà un ticket.", 409);
  return { entry: entry.id };
}
// Ticket créé à la main dans l'outil : la fiche garde son lien.
export async function linkTicket(db, b) {
  const entry = await first(
    db,
    "SELECT e.id,e.proposal,p.maturity,p.scope,p.archived_at FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.wiki=1",
    str(b.entry, "fiche", 250),
  );
  requireThat(entry, "Fiche introuvable.", 404);
  requireThat(!entry.archived_at, "Fiche archivée : pas de ticket.", 409);
  requireThat(entry.maturity === decided, "Un ticket se lie à une fiche « " + decided + " ».", 409);
  requireThat(!isEvolution(entry), "Évolution : pas de ticket tant qu'elle n'est pas incluse au périmètre.", 409);
  const tool = str(b.tool, "outil", 160),
    ref = str(b.reference, "référence du ticket", 400),
    url = ticketUrl(b.url),
    time = now(),
    ticket = id();
  // Une demande d'export en échec ou en attente est remplacée par ce lien.
  const [idle, ...idleArgs] = notRunning("ticket", "ticket_exports.id", time);
  const [, inserted] = await db.batch([
    sql(db, `DELETE FROM ticket_exports WHERE entry=? AND exported_at IS NULL AND ${idle}`, entry.id, ...idleArgs),
    sql(
      db,
      `INSERT INTO ticket_exports(id,entry,proposal,created,exported_at,external_tool,external_ref,external_url)
      SELECT ?,?,?,?,?,?,?,? WHERE ${ticketFree("?")}`,
      ticket,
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
// Ticket lié corrigé (outil, référence, lien), ou retiré : la fiche n'en a
// plus, et peut en recevoir un autre. Le ticket reste dans l'outil.
async function linkedEntry(db, b) {
  const entry = await first(
    db,
    `SELECT id FROM entries WHERE id=? AND ${linkedTicket("external_ticket")}`,
    str(b.entry, "fiche", 250),
  );
  requireThat(entry, "Cette fiche n'a pas de ticket lié.", 409);
  return entry.id;
}
export async function editTicket(db, b) {
  const entry = await linkedEntry(db, b);
  const tool = str(b.tool, "outil", 160),
    ref = str(b.reference, "référence du ticket", 400),
    url = ticketUrl(b.url),
    time = now();
  await db.batch([
    sql(db, "UPDATE entries SET external_ticket=json_object('tool',?,'ref',?,'url',?,'at',?) WHERE id=?", tool, ref, url, time, entry),
    // Le dernier ticket de la fiche (journal) suit.
    sql(
      db,
      `UPDATE ticket_exports SET external_tool=?,external_ref=?,external_url=? WHERE id=(
      SELECT id FROM ticket_exports WHERE entry=? AND exported_at IS NOT NULL ORDER BY exported_at DESC,rowid DESC LIMIT 1)`,
      tool,
      ref,
      url,
      entry,
    ),
  ]);
  return { entry, tool, reference: ref, url };
}
export async function unlinkTicket(db, b) {
  const entry = await linkedEntry(db, b);
  await sql(db, "UPDATE entries SET external_ticket=json_object('removed',json('true'),'at',?) WHERE id=?", now(), entry).run();
  return { entry };
}
// Demande d'export abandonnée (en attente ou en échec) : la fiche reste sans ticket.
export async function removeTicket(db, b) {
  const [idle, ...idleArgs] = notRunning("ticket", "ticket_exports.id", now());
  const result = await sql(
    db,
    `DELETE FROM ticket_exports WHERE id=? AND exported_at IS NULL AND ${idle}`,
    str(b.id, "ticket", 250),
    ...idleArgs,
  ).run();
  requireThat(result.changes === 1, "Ticket introuvable, exporté ou en cours d'export.", 409);
  return { id: b.id };
}
export async function requestExport(db, a, env) {
  requireDestination(env);
  const ticket = str(a.id, "ticket", 250),
    time = now();
  const r = await sql(
    db,
    `UPDATE jobs SET requested=?,error=NULL,claim=NULL,claim_until=NULL WHERE kind='ticket' AND target=?
    AND (claim IS NULL OR claim_until<=?)`,
    time,
    ticket,
    time,
  ).run();
  requireThat(r.changes === 1, "Ticket déjà exporté, réservé ou indisponible.", 409);
  return { id: ticket };
}
// Export par le runner : destination du projet, ticket réservé (claimTicket
// fait par claim_next_job) et marqueur à retrouver dans l'outil.
const ticketLease = 15 * 60 * 1000;
jobKind(
  "ticket",
  async (db, ticket, env) => {
    const destination = ticketDestination(env);
    if (!destination) return { error: "Destination des tickets non configurée." };
    await sql(db, `UPDATE ticket_exports SET proposal=${currentProposal} WHERE id=?`, ticket).run();
    const [job] = (await ticketRows(db)).filter((t) => t.id === ticket && t.status !== "exported");
    return job && { job: { ...job, marker: "Arbitr:" + ticket }, destination };
  },
  ticketLease,
);
// Outils MCP des agents : définition et appel (db, arguments, env).
export const tools = [
  {
    ...stringTool(
      "list_ready_tickets",
      "Lister la destination des tickets et les tickets demandés depuis arbitr, pas encore créés, avec contenu, commentaires de la fiche, propriétés et extrait source.",
      [],
    ),
    run: async (db, a, env) => {
      return {
        destination: requireDestination(env),
        tickets: (await ticketRows(db, true)).map((t) => ({ ...t, ref: wikiRef(t.ref) || undefined })),
      };
    },
  },
  {
    name: "set_ticket_destination",
    description:
      "Enregistrer où et comment créer les tickets du projet, après accord de l'utilisateur et une fois ton accès vérifié. Remplace la destination et la procédure précédentes. Écrit dans arbitr.tickets.md, partagé par toute l'équipe : arbitr suit cette procédure pour chaque ticket demandé depuis l'interface, avec les seuls outils de agent_tools.",
    inputSchema: {
      type: "object",
      properties: {
        tool: { type: "string", description: "Outil de tickets, ex. GitHub Issues, Linear, Jira." },
        target: { type: "string", description: "Où créer les tickets dans cet outil : dépôt, équipe, projet ou tableau." },
        instructions: {
          type: "string",
          description:
            "Procédure d'export, en Markdown, suivie telle quelle par l'agent qu'arbitr lance pour chaque ticket (" +
            procedureMax +
            " caractères au plus) : comment chercher un ticket existant par son marqueur, comment créer le ticket (outil ou commande et arguments exacts, champs, labels, assignation, modèle de contenu), comment rendre sa référence et son URL, et les pièges rencontrés. Ce que tu as vérifié qui marche, sans valeur propre à un ticket.",
        },
        agent_tools: {
          type: "array",
          items: { type: "string" },
          description:
            "Outils que l'agent lancé par arbitr peut utiliser pour suivre la procédure : outils MCP (mcp__linear ou mcp__linear__create_issue) ou commandes Bash(jira issue create *). Tous ceux dont la procédure a besoin, et rien d'autre ; la lecture des fichiers du dépôt est toujours permise. Inutile pour GitHub Issues et GitLab Issues (gh, glab).",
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
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/tickets/create": createTicket,
  "/api/tickets/link": linkTicket,
  "/api/tickets/edit": editTicket,
  "/api/tickets/unlink": unlinkTicket,
  "/api/tickets/remove": removeTicket,
  "/api/tickets/export": (db, b, env) => requestExport(db, b, env),
};
