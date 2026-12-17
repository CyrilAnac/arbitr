// Consignes des agents : préparation d'une transcription de réunion.
import assert from "node:assert/strict";
import test from "node:test";
import { agentInstructions, cardRules } from "../server/instructions.js";

test("consignes : pertinence commune, transcription préparée par l'agent MCP", () => {
  // Commun aux agents et au runner : hors sujet et passages douteux.
  assert.match(cardRules, /hors sujet[^\n]*ni carte ni question/);
  assert.match(cardRules, /mal transcrit[^\n]*ne fonde pas une carte/);
  assert.ok(agentInstructions.includes(cardRules));
  // Agent MCP seulement : questions sur la transcription, puis coupe mot pour mot.
  assert.match(agentInstructions, /pose-les à l'humain en une seule fois[^\n]*pas des questions ouvertes/);
  assert.match(agentInstructions, /seulement la partie utile, mot pour mot[^\n]*« \[…\] »/);
  assert.match(agentInstructions, /fichier « Réponses de … »\) se dépose entier/);
});
