import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { appFor } from "../server.mjs";

test("Android origin requires opt-in, access code and consent", async () => {
  const origin = "https://appassets.androidplatform.net";
  for (const opt of ["0", "1"]) {
    const key = "mobile-test-access-000";
    const srv = appFor(
      { ALLOW_ANDROID: opt, ANALYSIS_ACCESS: key, API: "secret" },
      {
        stub: {
          key: "API",
          kind: "text",
          label: "stub",
          async run() {
            return [];
          },
        },
      },
    ).listen(0, "127.0.0.1");
    try {
      await once(srv, "listening");
      const url = "http://127.0.0.1:" + srv.address().port + "/api/check/stub";
      const preflight = await fetch(url, {
        method: "OPTIONS",
        headers: { origin },
      });
      assert.equal(
        preflight.headers.get("access-control-allow-origin"),
        opt === "1" ? origin : null,
      );
      const check = async (o: string, access: string, consent: string) =>
        (
          await fetch(url, {
            method: "POST",
            headers: {
              Origin: o,
              "Sec-Fetch-Site": "cross-site",
              "X-Access": access,
              "X-Consent": consent,
              "Content-Type": "application/octet-stream",
            },
            body: "text",
          })
        ).status;
      assert.equal(await check("https://unrelated.example", key, "send"), 403);
      assert.equal(await check(origin, "wrong", "send"), 403);
      assert.equal(await check(origin, key, "no"), 403);
      assert.equal(await check(origin, key, "send"), opt === "1" ? 200 : 403);
    } finally {
      srv.close();
    }
  }
});
