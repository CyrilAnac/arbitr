import test from "node:test";
import assert from "node:assert/strict";
import { testEnv } from "./test-env.mjs";

test("pile tranchée d'un coup : wiki ou réflexion selon la maturité, brouillons compris, cartes changées laissées", async (t) => {
  const { call, state, seed } = testEnv(t);
  const s = await seed(["approved", "pending", "pending", "pending", "pending"]);
  const card = (n) => s.proposals.find((c) => c.title === "Carte " + n);
  const entry = s.entries[0];
  // Une mise à jour de la fiche publiée, dans une autre pile.
  await call("/api/import", {
    source: { title: "Suite", transcript: "Point 0 revu" },
    points: [{ title: "Carte 0", body: "Revue.", category: "Règle métier", quote: "Point 0 revu", target: entry.entry_id, base_rev: entry.entry_rev }],
  });
  const update = (await state()).proposals.find((c) => c.target);

  await call("/api/review/batch", { outcome: "ticket", cards: [card(1)] }, 400);
  await call("/api/review/batch", { outcome: "wiki", cards: [] }, 400);

  // Carte 2 changée entre-temps (révision dépassée) : laissée, les autres tranchées.
  await call("/api/review", { ...card(2), body: "Brouillon.", outcome: "pending" });
  const r = await call("/api/review/batch", {
    outcome: "wiki",
    cards: [{ ...card(1), maturity: "Décidé", scope: "Inclus", body: "Retouchée dans l'interface." }, card(2), card(3), update],
  });
  assert.equal(r.done, 3);
  assert.deepEqual(
    r.skipped.map((x) => x.title),
    ["Carte 2"],
  );
  const after = await state();
  const byTitle = (title) => after.entries.find((e) => e.title === title);
  assert.equal(byTitle("Carte 1").body, "Retouchée dans l'interface.");
  assert.equal(byTitle("Carte 1").maturity, "Décidé");
  // Sans maturité choisie, la carte est rangée en réflexion.
  assert.equal(byTitle("Carte 3").maturity, "Réflexion");
  assert.equal(after.entries.find((e) => e.entry_id === entry.entry_id).body, "Revue.");
  assert.equal(after.proposals.find((c) => c.title === "Carte 2" && !c.target).status, "pending");

  // Déjà tranchée : laissée ; écartées d'un coup.
  const rest = after.proposals.filter((c) => ["Carte 1", "Carte 2", "Carte 4"].includes(c.title) && !c.target);
  const out = await call("/api/review/batch", { outcome: "rejected", cards: rest });
  assert.equal(out.done, 2);
  assert.deepEqual(out.skipped, [{ id: rest.find((c) => c.title === "Carte 1").id, title: "Carte 1", reason: "déjà tranchée" }]);
  assert.deepEqual(
    (await state()).proposals.filter((c) => c.status === "rejected").map((c) => c.title).sort(),
    ["Carte 2", "Carte 4"],
  );
});

test("pile vérifiée dans le code ou commentée par IA d'un coup : cartes refusées laissées", async (t) => {
  const { call, state, seed } = testEnv(t);
  const s = await seed(["approved", "pending", "pending", "rejected"]);
  const card = (n) => s.proposals.find((c) => c.title === "Carte " + n);
  const ids = [0, 1, 2, 3].map((n) => card(n).id);
  const jobs = async (kind) =>
    (await state()).jobs
      .filter((j) => j.kind === kind)
      .map((j) => j.target)
      .sort();

  await call("/api/checks/batch", { ids: [] }, 400);
  await call("/api/ai/batch", { ids: "x" }, 400);

  const checks = await call("/api/checks/batch", { ids });
  assert.equal(checks.done, 3);
  assert.deepEqual(
    checks.skipped.map((x) => x.id),
    [card(3).id],
  );
  assert.deepEqual(await jobs("check"), ids.slice(0, 3).sort());

  const ai = await call("/api/ai/batch", { ids: [...ids, "inconnue"] });
  assert.equal(ai.done, 3);
  assert.deepEqual(
    ai.skipped.map((x) => x.id),
    [card(3).id, "inconnue"],
  );
  assert.deepEqual(await jobs("review"), ids.slice(0, 3).sort());
});
