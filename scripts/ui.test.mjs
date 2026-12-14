import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Dans un module de l'interface, un nom déclaré au premier niveau masque
// l'objet du navigateur du même nom (history.pushState, location…).
test("interface : aucun nom global du navigateur masqué", () => {
  const dir = new URL("../public/js/", import.meta.url);
  const app = [new URL("../public/app.js", import.meta.url), ...readdirSync(dir).map((f) => new URL(f, dir))]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const declared = [
    ...[...app.matchAll(/^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]),
    ...[...app.matchAll(/^import \{([^}]*)\}/gm)].flatMap((m) => m[1].split(",").map((x) => x.trim().split(" as ").pop())),
  ];
  assert.ok(declared.includes("render") && declared.includes("onAction"));
  const browser = ["history", "location", "navigator", "document", "window", "fetch", "screen", "close", "open", "print", "parent", "top", "self", "frames", "localStorage", "sessionStorage", "performance", "crypto", "alert", "confirm", "prompt", "setTimeout", "event", "origin"];
  assert.deepEqual(declared.filter((n) => browser.includes(n)), []);
});

// Les modules de l'interface ne sont chargés que par le navigateur : leur
// syntaxe se vérifie ici.
test("interface : modules sans erreur de syntaxe", () => {
  const dir = new URL("../public/js/", import.meta.url);
  for (const f of [new URL("../public/app.js", import.meta.url), ...readdirSync(dir).map((f) => new URL(f, dir))]) {
    const r = spawnSync(process.execPath, ["--check", fileURLToPath(f)], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  }
});
