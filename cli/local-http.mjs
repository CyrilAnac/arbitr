import { maxImportBytes, sizeError } from "../server/import-limits.js";
import { handle } from "../server/index.js";

// before : appelé avant d'envoyer la réponse (écriture des fichiers du dépôt).
export async function handleLocalRequest(req, res, port, env, before) {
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
    const out = await handle(request, env);
    await before?.();
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) {
    if (!res.headersSent && !res.destroyed)
      fail(500, "Le serveur local n’a pas pu traiter la requête.");
    console.error(e);
  }
}
