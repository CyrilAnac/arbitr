// Vérification du code d'une carte.
import { threadOf } from "./comments.js";
import { first, now, option, requireThat, rows, sql, str, stringTool } from "./core.js";
import { runnerSeen } from "./runner.js";

export const codeStatuses = ["Pas implémenté", "Partiellement", "Déjà fait", "Écart"];
export async function pendingChecks(db) {
  return rows(
    db,
    `SELECT p.id,p.title,p.body,p.category,p.maturity,p.priority,p.stakeholders,p.tags,p.scope,p.delivery,${threadOf("p")} AS comments,
    p.quote,s.title AS source_title,s.url AS source_url FROM proposals p JOIN sources s ON s.id=p.source
    WHERE p.status IN ('pending','approved') AND p.check_code=1
    AND NOT (p.status='approved' AND p.maturity='Réflexion')
    AND p.code_status IS NULL AND p.code_error IS NULL ORDER BY p.rowid`,
  );
}
// Un runner garde une vérification réservée tant qu'il renouvelle sa réservation.
const codeLease = 2 * 60 * 1000;
export async function claimNextCheck(db, a) {
  const key = str(a.operation_id, "operation_id", 160);
  await runnerSeen(db, a.runner);
  const time = now();
  const candidates = await rows(
    db,
    `SELECT p.id,p.title,p.body,p.category,p.maturity,p.priority,p.stakeholders,p.tags,p.scope,p.delivery,${threadOf("p")} AS comments,
    p.quote,s.title AS source_title,s.url AS source_url FROM proposals p JOIN sources s ON s.id=p.source
    WHERE p.status IN ('pending','approved') AND p.check_code=1
    AND NOT (p.status='approved' AND p.maturity='Réflexion')
    AND p.code_status IS NULL AND p.code_error IS NULL
    AND (p.code_claim IS NULL OR p.code_claim_until<=?) ORDER BY p.rowid LIMIT 5`,
    time,
  );
  for (const job of candidates) {
    const result = await sql(
      db,
      `UPDATE proposals SET code_claim=?,code_claim_until=? WHERE id=?
      AND check_code=1 AND code_status IS NULL AND code_error IS NULL
      AND (code_claim IS NULL OR code_claim_until<=?)`,
      key,
      new Date(Date.now() + codeLease).toISOString(),
      job.id,
      time,
    ).run();
    if (result.changes === 1) return { job, operation_id: key };
  }
  return { job: null };
}
export async function renewCheck(db, a) {
  const key = str(a.operation_id, "operation_id", 160);
  await runnerSeen(db, a.runner);
  const result = await sql(
    db,
    `UPDATE proposals SET code_claim_until=? WHERE id=? AND code_claim=?
    AND code_status IS NULL AND code_error IS NULL`,
    new Date(Date.now() + codeLease).toISOString(),
    str(a.id, "carte", 250),
    key,
  ).run();
  requireThat(
    result.changes === 1,
    "Vérification annulée ou reprise par un autre runner.",
    409,
  );
  return { id: a.id };
}
export async function failCheck(db, a) {
  const key = str(a.operation_id, "operation_id", 160);
  const result = await sql(
    db,
    `UPDATE proposals SET code_error=?,code_claim=NULL,code_claim_until=NULL
    WHERE id=? AND code_claim=? AND code_status IS NULL`,
    str(a.error, "erreur", 12000),
    str(a.id, "carte", 250),
    key,
  ).run();
  requireThat(
    result.changes === 1,
    "Vérification annulée ou reprise par un autre runner.",
    409,
  );
  return { id: a.id };
}
export async function requestCheck(db, proposalId) {
  const result = await sql(
    db,
    `UPDATE proposals SET check_code=1,code_status=NULL,code_comment=NULL,checked_at=NULL,
    code_claim=NULL,code_claim_until=NULL,code_error=NULL
    WHERE id=? AND status IN ('pending','approved') AND archived_at IS NULL
    AND NOT (status='approved' AND maturity='Réflexion')`,
    proposalId,
  ).run();
  requireThat(result.changes === 1, "Carte introuvable, écartée, archivée ou fiche en réflexion.", 404);
  return { id: proposalId };
}
export async function reportCheck(db, a) {
  const proposalId = str(a.id, "carte", 250),
    status = option(a.status, codeStatuses),
    comment = str(a.comment, "commentaire de vérification", 12000),
    key = a.operation_id ? str(a.operation_id, "operation_id", 160) : null,
    time = now();
  const result = await sql(
    db,
    `UPDATE proposals SET code_status=?,code_comment=?,checked_at=?,code_claim=NULL,code_claim_until=NULL
    WHERE id=? AND status IN ('pending','approved') AND check_code=1 AND code_status IS NULL
    AND code_error IS NULL AND (code_claim=? OR (? IS NULL AND (code_claim IS NULL OR code_claim_until<=?)))`,
    status,
    comment,
    time,
    proposalId,
    key,
    key,
    time,
  ).run();
  if (!result.changes) {
    const row = await first(
      db,
      "SELECT code_status,code_comment FROM proposals WHERE id=? AND status IN ('pending','approved') AND check_code=1",
      proposalId,
    );
    requireThat(
      row,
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
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  claim_next_code_check: claimNextCheck,
  renew_code_check: renewCheck,
  fail_code_check: failCheck,
};
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/checks/request": (db, b) => requestCheck(db, str(b.id, "carte", 250)),
};
