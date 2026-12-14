// Pilote un Chrome sans interface par CDP, quand l'extension du navigateur
// n'est pas connectée. Étapes en JSON : {go}, {js, label}, {wait}, {shot}.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
// Captures et profil Chrome jetable dans le dossier courant.
const dir = process.cwd();
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--remote-debugging-port=9333", "--user-data-dir=" + dir + "/profile",
  "--window-size=1400,900", "--no-first-run", "about:blank",
], { stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch("http://127.0.0.1:9333/json")).json(); if (targets.some((t) => t.type === "page")) break; } catch {}
  await wait(200);
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let n = 0; const pending = new Map(); const logs = [];
ws.addEventListener("message", (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") logs.push("ERR " + d.params.args.map((a) => a.value ?? a.description).join(" "));
});
const send = (method, params = {}) => new Promise((r) => { const id = ++n; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(dir + "/" + name + ".png", Buffer.from(r.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
const steps = JSON.parse(process.argv[2]);
for (const s of steps) {
  if (s.go) { await send("Page.navigate", { url: s.go }); await wait(1500); }
  if (s.js) console.log(s.label || "js", "→", JSON.stringify(await js(s.js)));
  if (s.wait) await wait(s.wait);
  if (s.shot) await shot(s.shot);
}
console.log(logs.join("\n") || "aucune erreur dans la console");
ws.close(); chrome.kill();
