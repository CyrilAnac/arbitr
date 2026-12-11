import { maxImportBytes, sizeError } from "../server/import-limits.js";

export async function handleLocalRequest(req, res, port, worker, db) {
  function fail(status, error) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify({ error }));
  }
  try {
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host)
    ) {
      req.resume();
      fail(403, "Hôte inconnu.");
      return;
    }
    if (Number(req.headers["content-length"]) > maxImportBytes) {
      req.resume();
      fail(413, sizeError);
      return;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > maxImportBytes) {
        req.resume();
        fail(413, sizeError);
        return;
      }
      chunks.push(chunk);
    }
    const request = new Request(
      new URL(req.url, "http://" + req.headers.host),
      {
        method: req.method,
        headers: req.headers,
        body: chunks.length ? Buffer.concat(chunks, size) : undefined,
      },
    );
    // db : la base seule, ou l'environnement complet du serveur arbitr.
    const out = await worker.fetch(request, db.DB ? db : { DB: db });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) {
    if (!res.headersSent && !res.destroyed)
      fail(500, "Le serveur local n’a pas pu traiter la requête.");
    console.error(e);
  }
}
