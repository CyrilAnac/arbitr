import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// public/app.js est un script classique : un nom déclaré au premier niveau
// masque l'objet du navigateur du même nom (history.pushState, location…).
test("interface : aucun nom global du navigateur masqué", () => {
  const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  const declared = [...app.matchAll(/^(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  const browser = ["history", "location", "navigator", "document", "window", "fetch", "screen", "close", "open", "print", "parent", "top", "self", "frames", "localStorage", "sessionStorage", "performance", "crypto", "alert", "confirm", "prompt", "setTimeout", "event", "origin"];
  assert.deepEqual(declared.filter((n) => browser.includes(n)), []);
});
