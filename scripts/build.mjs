import { readFile, writeFile, mkdir, cp } from "node:fs/promises";
const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const files = {
  "/": "public/index.html",
  "/arbitre.svg": "public/arbitre.svg",
  "/app.js": "public/app.js",
  "/styles.css": "public/styles.css",
};
const assets = Object.fromEntries(
  await Promise.all(
    Object.entries(files).map(async ([route, file]) => [
      route,
      await read(file),
    ]),
  ),
);
await mkdir("dist/server", { recursive: true });
await cp(".openai", "dist/.openai", { recursive: true });
await cp("drizzle", "dist/.openai/drizzle", { recursive: true });
await writeFile(
  "dist/server/index.js",
  "const assets=" +
    JSON.stringify(assets) +
    ";\nconst demo=" +
    (await read("server/demo.json")) +
    ";\n" +
    (await read("server/import-limits.js")) +
    "\n" +
    (await read("server/worker.js")),
);
