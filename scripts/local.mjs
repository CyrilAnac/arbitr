import http from "node:http";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import { database } from "./sqlite.mjs";
import worker from "../dist/server/index.js";
import { handleLocalRequest } from "./local-http.mjs";

mkdirSync(".data", { recursive: true });
// Reprend la base créée sous l’ancien nom du projet (aval).
if (existsSync(".data/aval.sqlite") && !existsSync(".data/arbitr.sqlite"))
  for (const ext of ["", "-wal", "-shm"])
    if (existsSync(".data/aval.sqlite" + ext))
      renameSync(".data/aval.sqlite" + ext, ".data/arbitr.sqlite" + ext);
const db = database(".data/arbitr.sqlite"),
  port = Number(process.env.PORT || 4173);
http
  .createServer((req, res) => handleLocalRequest(req, res, port, worker, db))
  .listen(port, "127.0.0.1", () =>
    console.log("arbitr : http://127.0.0.1:" + port),
  );
