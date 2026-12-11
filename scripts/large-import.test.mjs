import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { duplexPair } from "node:stream";
import { database } from "./sqlite.mjs";
import { handleLocalRequest } from "./local-http.mjs";
import { maxImportBytes } from "../server/import-limits.js";
import worker from "../dist/server/index.js";

// Exercise the HTTP parser, request stream and response through an in-process socket pair.
function client(db) {
  const server = http.createServer((req, res) =>
    handleLocalRequest(req, res, 4173, worker, db),
  );
  return (path, bytes, chunked = false) =>
    new Promise((resolve, reject) => {
      const headers = { host: "127.0.0.1:4173", connection: "close" };
      if (bytes) {
        headers["content-type"] = "application/json";
        if (!chunked) headers["content-length"] = bytes.length;
      }
      const req = http.request(
        {
          path,
          method: bytes ? "POST" : "GET",
          headers,
          createConnection() {
            const [client, peer] = duplexPair();
            server.emit("connection", peer);
            return client;
          },
        },
        (res) => {
          const parts = [];
          res
            .on("error", reject)
            .on("data", (p) => parts.push(p))
            .on("end", () => {
              try {
                resolve({
                  status: res.statusCode,
                  data: JSON.parse(Buffer.concat(parts).toString()),
                });
              } catch (e) {
                reject(e);
              }
            });
        },
      );
      req.on("error", reject);
      if (bytes)
        for (let i = 0; i < bytes.length; i += 65536)
          req.write(bytes.subarray(i, i + 65536));
      req.end();
    });
}

test("import HTTP volumineux, fidélité Unicode et reprise après interruption", async (t) => {
  const db = database(":memory:");
  t.after(() => db.close());
  const request = client(db);
  const project = (
    await request("/api/projects", Buffer.from('{"name":"Import long"}'))
  ).data.id;
  const quote = "Décision validée",
    transcript =
      "é".repeat(131071) + "🎯" + "Réunion client. ".repeat(280000) + quote;
  const points = Array.from({ length: 5000 }, (_, i) => ({
    title: "Point " + i,
    body: "Lire la décision",
    quote,
    category: "Décision métier",
  }));
  const body = { source: { title: "Long atelier", transcript }, points };
  const bytes = Buffer.from(JSON.stringify(body));
  assert.ok(bytes.length > 5_000_000);
  const path = "/api/import?project=" + project;
  const bad = {
    ...body,
    points: [...points.slice(0, -1), { ...points.at(-1), quote: "absent" }],
  };
  const invalid = await request(path, Buffer.from(JSON.stringify(bad)));
  assert.equal(invalid.status, 400);
  assert.equal(
    (await request("/api/state?project=" + project)).data.sources.length,
    0,
  );
  const imported = await request(path, bytes, true);
  assert.equal(imported.status, 200, JSON.stringify(imported.data));
  assert.equal(imported.data.count, 5000);
  const source = await request(
    "/api/source?project=" + project + "&id=" + imported.data.source,
  );
  assert.equal(source.data.transcript, transcript);
  const again = await request(path, bytes);
  assert.equal(again.data.duplicate, true);
  assert.equal(again.data.first_point, imported.data.first_point);
  const state = (await request("/api/state?project=" + project)).data;
  assert.equal(state.proposals.length, 5000);
  assert.equal(state.sources.length, 1);
});

test("dépassement du plafond HTTP : réponse JSON 413 avec et sans Content-Length", async (t) => {
  const db = database(":memory:");
  t.after(() => db.close());
  const request = client(db),
    path = "/api/import",
    large = Buffer.alloc(maxImportBytes + 1, 32);
  for (const chunked of [true, false]) {
    const result = await request(path, large, chunked);
    assert.equal(result.status, 413);
    assert.match(result.data.error, /16 Mio/);
  }
  assert.equal((await request("/api/state")).status, 200);
});
