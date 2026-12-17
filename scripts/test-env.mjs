// Projet arbitr en mémoire pour les tests, configuré comme par le CLI.
import assert from "node:assert/strict";
import { database } from "../server/db.js";
import { handle, runner } from "../server/index.js";

export function testEnv(t) {
  const db = database(":memory:");
  t?.after(() => db.close());
  let destination = null;
  let settings = { stakeholders: ["Client", "Équipe"] };
  const env = {
    DB: db,
    PROJECT: { id: "test", name: "Projet test" },
    TICKETS: { get: () => destination, set: (d) => (destination = d), suggest: () => null },
    SETTINGS: { get: () => settings, set: (v) => (settings = { ...settings, ...v }) },
    AUTHOR: "Cyril",
  };
  async function call(path, body, expected = 200) {
    const res = await handle(
      new Request("http://localhost" + path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      }),
      env,
    );
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
  }
  async function tool(name, args = {}, failure = false) {
    const res = await call("/mcp", {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    });
    const text = res.result.content[0].text;
    assert.equal(!!res.result.isError, failure, text);
    if (!failure) return JSON.parse(text);
  }
  // Appel du runner, hors MCP : refusé (failure) ou rendu comme par le CLI.
  async function runnerCall(name, args = {}, failure = false) {
    try {
      const result = JSON.parse(JSON.stringify(await runner(env, name, args)));
      assert.ok(!failure, "refus attendu pour " + name);
      return result;
    } catch (e) {
      if (!failure || e.code === "ERR_ASSERTION") throw e;
    }
  }
  const state = () => call("/api/state");
  // Une source et ses cartes, chacune tranchée selon son statut.
  async function seed(statuses) {
    const points = statuses.map((_, i) => ({
      title: "Carte " + i,
      body: "Contenu " + i + ".",
      category: "Règle métier",
      quote: "Point " + i,
    }));
    await call("/api/import", {
      source: { title: "Atelier", transcript: points.map((p) => p.quote).join("\n") },
      points,
    });
    const cards = (await state()).proposals;
    for (const [i, status] of statuses.entries()) {
      if (status === "pending") continue;
      const card = cards.find((c) => c.title === "Carte " + i);
      // Fiche validée : décidée et incluse au périmètre, donc dans le wiki en vigueur.
      await call("/api/review", {
        ...card,
        outcome: status === "approved" ? "wiki" : status,
        ...(status === "approved" ? { maturity: "Décidé", scope: "Inclus" } : {}),
      });
    }
    return state();
  }
  // Travail du runner sur une cible (table jobs), null sans travail.
  const job = (kind, target) => db.get("SELECT * FROM jobs WHERE kind=? AND target=?", kind, target);
  return { db, env, call, tool, runner: runnerCall, state, seed, job, elapse: () => elapse(db) };
}
// Délai d'annulation écoulé : les travaux différés (ticket demandé en
// tranchant une carte) deviennent disponibles.
export const elapse = (db) => db.run("UPDATE jobs SET requested=? WHERE requested>?", new Date().toISOString(), new Date().toISOString());
