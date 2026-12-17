// Mise à jour sans recharger la page.
import { aiInFlight, aiReviewInfo, aiState, checkInFlight, checkState, codeCheckInfo, fixInFlight, fixInfo, fixState, hypothesisInfo, hypothesisState } from "./agents.js";
import { $ } from "./base.js";
import { loadState, render, runState, seenSources, toast } from "./core.js";
import { current } from "./review.js";
import { askInFlight, askList } from "./search.js";
import { jobInFlight } from "./sources.js";
import { busy, data, epoch, selected, setData, sheetActive, sheetTabs } from "./state.js";
import { ficheTicket, ticketState } from "./tickets.js";

// Les sources envoyées par un agent et les résultats des vérifications
// apparaissent sans recharger la page. Pendant une saisie, seul le bloc de
// vérification de la carte affichée est mis à jour.
const hypothesisFields = ["ai_hypothesis", "ai_at", "hypothesis_job"];
const liveFields = ["code_status", "code_comment", "checked_at", "code_rev", "check_job", "ai_review", "ai_at", "ai_rev", "review_job", "fix", "fix_at", "fix_request", "fix_job"];
function signature(d) {
  const seen = d.project.runner_seen;
  return JSON.stringify([
    d.sources.map((s) => s.id),
    // Une relance garde l'ancien résultat : la date dit qu'il a changé.
    d.proposals.map((p) => [p.id, p.status, p.rev, p.checked_at, checkState(p), p.ai_at, aiState(p), p.check_job?.error, p.fix_at, fixState(p)]),
    d.sources.map((s) => s.key_document),
    d.tickets.map((t) => [t.id, t.status, t.rev, t.external_ref, ticketState(t)]),
    d.revisions.length,
    d.settings,
    d.me,
    d.ticketDestination,
    d.entries.map((e) => [e.entry_id, e.entry_rev, e.published, e.id]),
    !!seen && Date.now() - Date.parse(seen) < 30000,
    d.project.runner_agent,
    d.project.runner_agent_error,
    d.questions.map((q) => [q.id, q.rev, q.status, hypothesisState(q), q.ai_at]),
    d.asks.map((a) => [a.id, a.answered_at]),
    d.jobs.filter((j) => j.kind === "ask").map((j) => [j.target, runState(j)]),
  ]);
}
async function refresh() {
  if (!data || busy || document.hidden) return;
  const seq = epoch,
    before = data.sources.map((s) => s.id),
    pendingBefore = new Set(
      data.proposals.filter((x) => x.status === "pending").map((x) => x.id),
    ),
    old = signature(data);
  const d = await loadState();
  if (seq !== epoch || busy) return;
  if (signature(d) === old) {
    data.project = d.project;
    return;
  }
  const typing =
    $("#dialog").open || document.activeElement?.closest("input, textarea, select");
  if (typing) {
    const byId = new Map(d.proposals.map((p) => [p.id, p]));
    for (const p of data.proposals)
      if (byId.has(p.id))
        for (const k of liveFields) p[k] = byId.get(p.id)[k];
    data.project = d.project;
    // Ticket d'une fiche ouverte : création suivie en direct.
    const zone = $("#sheet .ticket-zone") || $("#dialog .ticket-zone");
    if (zone) {
      data.tickets = d.tickets;
      const fresh = new Map(d.entries.map((e) => [e.entry_id, e]));
      for (const e of data.entries) if (fresh.has(e.entry_id)) e.external_ticket = fresh.get(e.entry_id).external_ticket;
      const x = data.entries.find((e) => e.entry_id === zone.dataset.ticketEntry);
      if (x) zone.outerHTML = ficheTicket(x);
    }
    const shown = data.proposals.find((p) => p.id === selected);
    if (shown) {
      const code = $("#detail .code-check"),
        ai = $("#detail .ai-review");
      if (code) code.outerHTML = codeCheckInfo(current(shown));
      if (ai) ai.outerHTML = aiReviewInfo(current(shown));
    }
    // Correction proposée, hors de la demande en cours de saisie.
    for (const zone of document.querySelectorAll("[data-fix-panel]")) {
      const p = data.proposals.find((x) => x.id === zone.dataset.fixPanel);
      if (p && !zone.contains(document.activeElement)) zone.outerHTML = fixInfo(p.id === selected ? current(p) : p);
    }
    // Demandes à l'IA de l'onglet de recherche, pendant une saisie.
    const asks = $("#sheet [data-ask-list]");
    if (asks && sheetTabs[sheetActive]?.kind === "empty") {
      data.asks = d.asks;
      data.jobs = d.jobs;
      asks.outerHTML = askList(sheetTabs[sheetActive]);
    }
    // Hypothèse IA de la question affichée, pendant la saisie de la réponse.
    const hyp = $("#detail .hypothesis, #sheet .hypothesis");
    if (hyp) {
      const fresh = d.questions.find((q) => q.id === hyp.dataset.hypothesis);
      const q = data.questions.find((x) => x.id === hyp.dataset.hypothesis);
      if (fresh && q) {
        for (const k of hypothesisFields) q[k] = fresh[k];
        hyp.outerHTML = hypothesisInfo(q);
      }
    }
    return;
  }
  seenSources();
  setData(d);
  render();
  const fresh = d.sources.filter((s) => !before.includes(s.id));
  const edits = d.proposals.filter(
    (x) =>
      x.origin === "repo" &&
      x.status === "pending" &&
      !pendingBefore.has(x.id),
  );
  if (edits.length && !fresh.length)
    toast(
      edits.length > 1
        ? edits.length + " fiches modifiées dans le dépôt à arbitrer."
        : "Fiche modifiée dans le dépôt : " + edits[0].title,
    );
  if (fresh.length)
    toast(
      fresh.length > 1
        ? fresh.length + " nouveaux paquets à arbitrer."
        : "Nouveau paquet : " + fresh[0].title,
    );
}
let pollTimer;
export function poll(delay) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(
    async () => {
      try {
        await refresh();
      } catch {}
      poll();
    },
    delay ??
      (data?.proposals.some(checkInFlight) ||
      data?.proposals.some(aiInFlight) ||
      data?.proposals.some(fixInFlight) ||
      (data && askInFlight()) ||
      data?.tickets.some((t) => t.status !== "exported" && !t.export_error) ||
      data?.source_jobs.some(jobInFlight)
        ? 2500
        : 8000),
  );
}
