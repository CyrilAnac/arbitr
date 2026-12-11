// Assemble le serveur : interface embarquée + limites d'import + worker.
import { readFile, writeFile, mkdir } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const read = (file) => readFile(new URL(file, root), "utf8");
const files = {
  "/": "public/index.html",
  "/arbitre.svg": "public/arbitre.svg",
  "/app.js": "public/app.js",
  "/styles.css": "public/styles.css",
};
const assets = Object.fromEntries(
  await Promise.all(
    Object.entries(files).map(async ([route, file]) => [route, await read(file)]),
  ),
);
await mkdir(new URL("dist/server/", root), { recursive: true });
await writeFile(
  new URL("dist/server/index.js", root),
  "const assets=" +
    JSON.stringify(assets) +
    ";\n" +
    (await read("server/import-limits.js")) +
    "\n" +
    (await read("server/worker.js")),
);
