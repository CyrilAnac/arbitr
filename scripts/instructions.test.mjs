// Consignes et dépôt d'une transcription : doutes en commentaire de la carte.
import assert from "node:assert/strict";
import test from "node:test";
import { agentInstructions, cardRules } from "../server/instructions.js";
import { testEnv } from "./test-env.mjs";

test("consignes : proposer dans le doute, doute de transcription en commentaire", () => {
  // Commun aux agents et au runner.
  assert.match(cardRules, /Dans le doute, propose la carte/);
  assert.match(cardRules, /décris le doute dans doubt/);
  assert.ok(agentInstructions.includes(cardRules));
  // L'agent dépose le document entier.
  assert.match(agentInstructions, /source\.transcript : le document entier, tel quel/);
});

test("doubt : commentaire de l'agent sur la carte, contrôlé avec le reste", async (t) => {
  const { tool, state } = testEnv(t);
  const transcript = "Paul : le paiement passe par Strip, enfin Stripe je crois.\nMarie : les relances partent après 7 jours.";
  const point = (title, quote, extra = {}) => ({ title, body: title + ".", quote, category: "Décision projet", ...extra });
  // doubt invalide : tout le lot est refusé.
  await tool("submit_proposals", { source: { title: "Atelier", transcript }, points: [point("Paiement Stripe", "le paiement passe par Strip", { doubt: 3 })] }, true);
  await tool("submit_proposals", { source: { title: "Atelier", transcript }, points: [point("Paiement Stripe", "le paiement passe par Strip", { doubt: "x".repeat(2001) })] }, true);
  assert.equal((await state()).proposals.length, 0);
  await tool("submit_proposals", {
    source: { title: "Atelier", transcript },
    points: [
      point("Paiement par Stripe", "le paiement passe par Strip, enfin Stripe je crois", { doubt: "  « Strip » : lu Stripe ; autre lecture possible : Stripe Connect.  " }),
      point("Relance après 7 jours", "les relances partent après 7 jours", { doubt: "" }),
    ],
  });
  const s = await state();
  const card = (title) => s.proposals.find((p) => p.title === title);
  const on = (p) => s.comments.filter((c) => c.proposal === p.id);
  assert.deepEqual(
    on(card("Paiement par Stripe")).map((c) => [c.author, c.agent, c.body]),
    [["Agent", 1, "« Strip » : lu Stripe ; autre lecture possible : Stripe Connect."]],
  );
  assert.equal(on(card("Relance après 7 jours")).length, 0);
});
