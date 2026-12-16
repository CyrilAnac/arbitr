// Vérification du code d'une carte.
import { threadOf } from "./comments.js";
import { first, now, option, requireThat, rows, sql, str, stringTool } from "./core.js";
import { heldBy, jobKind, requestEach, requestJob } from "./jobs.js";

export const codeStatuses = ["Pas implémenté", "Partiellement", "Déjà fait", "Écart"];
const checkColumns = `p.id,p.title,p.body,p.category,p.maturity,p.priority,p.stakeholders,p.tags,p.scope,p.delivery,
  ${threadOf("p")} AS comments,p.quote,s.title AS source_title,s.url AS source_url`;
// Carte vérifiable : à trancher ou validée, sauf fiche en réflexion.
const checkable = "p.status IN ('pending','approved') AND NOT (p.status='approved' AND p.maturity='Réflexion')";
export async function pendingChecks(db) {
  return rows(
    db,
    `SELECT ${checkColumns} FROM jobs j JOIN proposals p ON p.id=j.target JOIN sources s ON s.id=p.source
    WHERE j.kind='check' AND j.error IS NULL AND ${checkable} ORDER BY p.rowid`,
  );
}
jobKind("check", async (db, target) => {
  const job = await first(
    db,
    `SELECT ${checkColumns} FROM proposals p JOIN sources s ON s.id=p.source
    WHERE p.id=? AND ${checkable} AND p.code_status IS NULL`,
    target,
  );
  return job && { job };
});
export async function requestCheck(db, proposalId) {
  requireThat(
    await first(db, `SELECT 1 AS ok FROM proposals p WHERE p.id=? AND p.archived_at IS NULL AND ${checkable}`, proposalId),
    "Carte introuvable, écartée, archivée ou fiche en réflexion.",
    404,
  );
  await db.batch([
    sql(db, "UPDATE proposals SET code_status=NULL,code_comment=NULL,checked_at=NULL WHERE id=?", proposalId),
    requestJob(db, "check", proposalId),
  ]);
  return { id: proposalId };
}
// Constat du runner (réservation operation_id) ou d'un agent (sans réservation).
export async function reportCheck(db, a) {
  const proposalId = str(a.id, "carte", 250),
    status = option(a.status, codeStatuses),
    comment = str(a.comment, "commentaire de vérification", 12000),
    key = a.operation_id ? str(a.operation_id, "operation_id", 160) : null,
    time = now();
  const [held, ...heldArgs] = heldBy("check", "proposals.id", key, time);
  const result = await sql(
    db,
    `UPDATE proposals SET code_status=?,code_comment=?,checked_at=?
    WHERE id=? AND status IN ('pending','approved') AND code_status IS NULL AND ${held}`,
    status,
    comment,
    time,
    proposalId,
    ...heldArgs,
  ).run();
  if (!result.changes) {
    const row = await first(
      db,
      `SELECT code_status,code_comment,EXISTS(SELECT 1 FROM jobs WHERE kind='check' AND target=p.id) AS requested
      FROM proposals p WHERE id=? AND status IN ('pending','approved')`,
      proposalId,
    );
    requireThat(
      row && (row.code_status || row.requested),
      "Cette carte ne figure pas dans les vérifications demandées.",
      404,
    );
    requireThat(
      row.code_status === status && row.code_comment === comment,
      "Un autre résultat a déjà été enregistré pour cette carte.",
      409,
    );
  }
  return { id: proposalId, status, comment };
}
// Outils MCP des agents : définition et appel (db, arguments, env).
export const tools = [
  {
    ...stringTool(
      "list_pending_code_checks",
      "Lister les cartes sélectionnées à comparer au code du projet.",
      [],
    ),
    run: (db, a) => pendingChecks(db),
  },
  {
    name: "report_code_check",
    description:
      "Enregistrer le constat sur une carte sélectionnée, avec un commentaire expliquant les éléments trouvés dans le code.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        status: { type: "string", enum: codeStatuses },
        comment: { type: "string", minLength: 1, maxLength: 12000 },
        operation_id: { type: "string" },
      },
      required: ["id", "status", "comment"],
    },
    run: reportCheck,
  },
];
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/checks/request": (db, b) => requestCheck(db, str(b.id, "carte", 250)),
  "/api/checks/batch": (db, b) => requestEach(db, b.ids, requestCheck),
};
