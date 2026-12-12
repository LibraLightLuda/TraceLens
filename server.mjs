import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { providers } from "./providers.mjs";
import { inspect, limit } from "./src/format.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const sha = (x) => createHash("sha256").update(x).digest();
export function appFor(env = process.env, registry = providers) {
  const app = express(),
    access = env.ANALYSIS_ACCESS || "";
  const enabled = Object.entries(registry).filter(
    ([, p]) =>
      env[p.key] && (!p.requires || env[p.requires]) && access.length >= 16,
  );
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "default-src": ["'self'"],
          "script-src": ["'self'", "'wasm-unsafe-eval'"],
          "worker-src": ["'self'", "blob:"],
          "connect-src": ["'self'", "https:", "blob:"],
          "img-src": ["'self'", "data:", "blob:"],
          "object-src": ["'none'"],
          "frame-ancestors": ["'none'"],
          "upgrade-insecure-requests": null,
        },
      },
    }),
  );
  // Optional mobile builds call a fixed HTTPS backend. No credentials in the app.
  const appOrigin = "https://appassets.androidplatform.net";
  const mobileRequest = (req) =>
    env.ALLOW_ANDROID === "1" && req.get("Origin") === appOrigin;
  app.use("/api", (req, res, next) => {
    if (mobileRequest(req)) {
      res.vary("Origin");
      res.set("Access-Control-Allow-Origin", appOrigin);
      res.set(
        "Access-Control-Allow-Headers",
        "Content-Type, X-Access, X-Consent",
      );
      res.set("Access-Control-Allow-Methods", "GET, POST");
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/config", (req, res) =>
    res.json({
      model: existsSync("dist/models/smaug.onnx"),
      providers: enabled.map(([id, { label, kind }]) => ({ id, label, kind })),
    }),
  );
  const active = new Map();
  let day = "",
    used = 0,
    running = 0;
  const budget = Number(env.MAX_EXTERNAL_PER_DAY || 30);
  app.post(
    "/api/check/:id",
    rateLimit({
      windowMs: 60000,
      limit: 6,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    }),
    (req, res, next) => {
      const p = enabled.find(([id]) => id === req.params.id)?.[1];
      if (!p) return res.sendStatus(404);
      if (
        (req.get("Sec-Fetch-Site") === "cross-site" && !mobileRequest(req)) ||
        req.get("X-Consent") !== "send" ||
        !timingSafeEqual(sha(access), sha(req.get("X-Access") || ""))
      )
        return res.sendStatus(403);
      res.locals.p = p;
      return express.raw({
        type: "application/octet-stream",
        limit: p.kind === "image" ? limit : 120000,
        inflate: false,
      })(req, res, next);
    },
    async (req, res) => {
      const p = res.locals.p,
        b = req.body;
      if (!Buffer.isBuffer(b) || !b.length) return res.sendStatus(400);
      let mime = "text/plain";
      try {
        if (p.kind === "image") mime = inspect(b).mime;
        else {
          const t = new TextDecoder("utf-8", { fatal: true }).decode(b);
          if (
            t.length < (p.min || 1) ||
            !t.trim() ||
            t.length > 30000 ||
            t.includes("\0")
          )
            return res.sendStatus(400);
        }
      } catch {
        return res.sendStatus(400);
      }
      const key = req.params.id + sha(b).toString("hex");
      const today = new Date().toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        used = 0;
      }
      for (const [k, v] of active) if (v.exp < Date.now()) active.delete(k);
      if (!active.has(key)) {
        if (!Number.isSafeInteger(budget) || used >= budget || running >= 3)
          return res.sendStatus(429);
        used++;
        running++;
        const promise = p
          .run(b, mime, AbortSignal.timeout(30000))
          .catch((err) => {
            active.delete(key);
            throw err;
          })
          .finally(() => {
            running--;
          });
        active.set(key, { exp: Date.now() + 300000, promise });
        setTimeout(() => {
          if (active.get(key)?.promise === promise) active.delete(key);
        }, 300000).unref();
      }
      try {
        res.json(await active.get(key).promise);
      } catch {
        res.sendStatus(502);
      }
    },
  );
  app.use("/api", (_req, res) => res.sendStatus(404));
  app.use(
    express.static(resolve("dist"), {
      setHeaders: (res, path) => {
        if (path.endsWith(".onnx"))
          res.set("Cache-Control", "public, max-age=86400");
      },
    }),
  );
  app.use((err, req, res, next) =>
    res.sendStatus(err.status === 413 ? 413 : 400),
  );
  return app;
}
if (pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT || 47183);
  const server = appFor().listen(port, process.env.HOST || "127.0.0.1", () =>
    console.log(
      "TraceLens  http://" +
        (process.env.HOST || "127.0.0.1") +
        ":" +
        server.address().port +
        "/",
    ),
  );
  server.requestTimeout = 45000;
}
