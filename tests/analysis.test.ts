import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeText, english } from "../src/text";
import {
  annotate,
  summary,
  verdict,
  type Report,
  type Signal,
} from "../src/core";
import { inspect, limit } from "../src/format.js";
import { appFor } from "../server.mjs";
import {
  openaiResults,
  verifyResults,
  gptResults,
  copyResults,
} from "../providers.mjs";
import { once } from "node:events";
const mock = (...s: Signal[]): Report => ({
  kind: "image",
  info: "",
  time: "",
  key: "",
  evidence: s.map((signal) => ({ name: "", title: "", detail: "", signal })),
});
test("absence is inconclusive", () =>
  assert.equal(verdict(mock("none", "error", "skipped")).title, "판단 유보"));
test("weak signal never proves human origin", () =>
  assert.equal(verdict(mock("weak")).title, "판단 유보"));
test("disagreement defers", () =>
  assert.equal(verdict(mock("metadata", "weak")).confidence, "근거 상충"));
test("signed untrusted is limited", () =>
  assert.equal(verdict(mock("signed", "stat")).confidence, "제한적"));
test("confirmed signal outranks classifier", () =>
  assert.equal(verdict(mock("weak", "confirmed")).confidence, "높음"));
test("independent strong signals raise confidence", () =>
  assert.equal(verdict(mock("stat", "metadata")).confidence, "중간"));
test("short Korean text is inconclusive", () =>
  assert.equal(
    verdict(analyzeText("고양이는 어디 갔지?", "k")).title,
    "판단 유보",
  ));
test("repeated paragraphs and redaction", () => {
  const r = analyzeText(
    "또한 비공개이름 이야기를 구체적으로 이해할 수 있습니다. ".repeat(12) +
      "\n다음 문단입니다.",
    "key",
  );
  assert.ok(r.segments![0].reasons.length);
  assert.equal(r.segments!.at(-1)?.paragraph, 2);
  assert.doesNotMatch(summary(r), /비공개이름/);
  assert.ok(summary(r).includes("key"));
});
test("empty prose rejected", () =>
  assert.throws(() => analyzeText("...!", "")));
test("trained English trees return a finite bounded score", () => {
  const x = english(
    "I had an early train to catch, so I set the alarm for five in the morning. ".repeat(
      8,
    ),
  );
  assert.ok(x > 0 && x < 1);
});
test("file signature enforced", () => {
  for (const b of [
    Buffer.alloc(0),
    Buffer.alloc(limit + 1),
    Buffer.from("<svg>untrusted file content</svg>"),
  ])
    assert.throws(() => inspect(b));
});
test("PNG dimensions and oversized header", () => {
  const b = Buffer.from(
    "89504e470d0a1a0a0000000d494844520000040000000300",
    "hex",
  );
  assert.equal(inspect(b).h, 768);
  b.writeUInt32BE(80000, 16);
  assert.throws(() => inspect(b));
});
test("OpenAI response preserves negative results and trust states", () => {
  assert.deepEqual(
    openaiResults({
      results: [
        { type: "synthid", outcome: "not_detected" },
        { type: "c2pa", outcome: "detected", validation_state: "valid" },
      ],
    }).map((x) => x.signal),
    ["none", "signed"],
  );
  assert.equal(
    openaiResults({
      results: [{ type: "synthid", outcome: "detected", model: "m" }],
    })[0].signal,
    "confirmed",
  );
  assert.throws(() => openaiResults({ results: [] }));
});
test("Google and GPTZero reject unknown schemas", () => {
  assert.equal(
    verifyResults({ aiGeneratedLikelihood: "VERY_HIGH" })[0].signal,
    "stat",
  );
  assert.throws(() => verifyResults({ aiGeneratedLikelihood: "UNKNOWN" }));
  assert.throws(() => gptResults({ documents: [{}] }));
  assert.equal(
    gptResults({ documents: [{ predicted_class: "mixed" }] })[0].signal,
    "mixed",
  );
});
test("Copyleaks marks only intersecting sentences", () => {
  const t = "첫 문장입니다.\n다음 문장입니다.";
  const r = analyzeText(t, "k");
  const list = copyResults({
    results: [
      { classification: 1 },
      {
        classification: 2,
        matches: [{ text: { chars: { starts: [10], lengths: [2] } } }],
      },
    ],
  });
  assert.equal(list[0].signal, "mixed");
  const result = annotate(r, t, list);
  assert.equal(result![0].reasons.length, 0);
  assert.equal(result![1].reasons.length, 1);
});
test("server authentication, deduplication, limits, no key exposure", async () => {
  let calls = 0;
  const key = "test-access-abcdef012345";
  const srv = appFor(
    {
      ANALYSIS_ACCESS: key,
      SECRET: "do-not-expose",
      MAX_EXTERNAL_PER_DAY: "1",
    },
    {
      fake: {
        kind: "text",
        key: "SECRET",
        label: "Fake",
        async run() {
          calls++;
          return [{ signal: "none" }];
        },
      },
    },
  ).listen(0, "127.0.0.1");
  try {
    await once(srv, "listening");
    const base = "http://127.0.0.1:" + srv.address().port;
    const config = await (await fetch(base + "/api/config")).text();
    assert.doesNotMatch(config, /do-not-expose|test-access/);
    const request = (body = "test", access = key, consent = "send") =>
      fetch(base + "/api/check/fake", {
        method: "POST",
        body,
        headers: {
          "x-access": access,
          "x-consent": consent,
          "content-type": "application/octet-stream",
        },
      }).then((x) => x.status);
    assert.equal(await request("test", "wrong"), 403);
    assert.equal(await request("test", key, "no"), 403);
    assert.equal(await request("   "), 400);
    assert.deepEqual(await Promise.all([request(), request()]), [200, 200]);
    assert.equal(calls, 1);
    assert.equal(await request("other"), 429);
    assert.equal(await request(), 429);
  } finally {
    srv.close();
  }
});
