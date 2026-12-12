// Desktop JS integration harness. Actual desktop ONNX JNI executes the same Java inference method.
// Android system APIs and the WebView messaging transport are simulated.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, delimiter } from "node:path";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
const root = resolve(".lab/apk/assets");
assert(existsSync(root + "/models/smaug.onnx"));
const app = express();
app.get("/incoming/image", (_, res) => res.send(readFileSync(".lab/ddb.png")));
app.get("/incoming/text", (_, res) =>
  res.send("문서 선택기로 읽은 텍스트입니다."),
);
app.use(express.static(root));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 384, height: 815 },
    isMobile: true,
    hasTouch: true,
  });
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/")) problems.push(r.url());
  });
  await page.exposeFunction("compute", (str) => {
    const data = Buffer.from(str, "base64");
    assert.equal(data.length, 528 * 528 * 3);
    writeFileSync(".lab/check.rgb", data);
    const classpath = [
      ".lab/check-classes",
      ".lab/ort-desktop.jar",
      process.env.ANDROID_HOME + "/platforms/android-36/android.jar",
    ].join(delimiter);
    const number = Number(
      execFileSync(
        "java",
        [
          "-cp",
          classpath,
          "io.github.libralightluda.tracelens.CheckVision",
          root + "/models/smaug.onnx",
          ".lab/check.rgb",
        ],
        { encoding: "utf8" },
      ).trim(),
    );
    console.log("Desktop native ORT from APK model", number);
    assert(Math.abs(number - 0.9998781) < 0.002);
    return String(number);
  });
  await page.addInitScript(() => {
    window.actions = [];
    window.TraceAndroid = {
      postMessage: async (msg) => {
        if (msg instanceof ArrayBuffer) {
          let s = "";
          const a = new Uint8Array(msg);
          for (let i = 0; i < a.length; i += 16384)
            s += String.fromCharCode(...a.subarray(i, i + 16384));
          const score = await window.compute(btoa(s));
          window.TraceLensReceive("score", score);
          return;
        }
        const data = JSON.parse(msg);
        window.actions.push(data);
        const replies = {
          ready: ["ready", "native"],
          pickImage: ["image", "/incoming/image"],
          pickText: ["file", "/incoming/text"],
          pasteText: ["text", "붙여넣기 샘플"],
          pasteImage: ["url", "https://example.com/picture.jpg"],
        };
        if (replies[data.action])
          setTimeout(() => window.TraceLensReceive(...replies[data.action]), 0);
      },
    };
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("클립보드에서 붙여넣기");
  await page.waitForSelector("input[type=url]");
  assert(await page.evaluate(() => window.TraceLensBack()));
  await click("이미지 선택");
  await page.getByText("내장 시각 모델로 검사").click();
  await page.locator("meter").waitFor({ timeout: 80000 });
  await page.locator(".veil").waitFor({ state: "hidden" });
  await click("저장");
  await click("공유");
  await click("인쇄");
  const reports = await page.evaluate(() =>
    window.actions.filter((x) => ["save", "share", "print"].includes(x.action)),
  );
  assert.deepEqual(
    reports.map((x) => x.action),
    ["save", "share", "print"],
  );
  assert(reports[0].text.includes("SHA-256"));
  assert.equal(reports[0].text, reports[1].text);
  assert(await page.evaluate(() => window.TraceLensBack()));
  await click("텍스트 분석");
  await click("파일 열기");
  await page.waitForFunction(() =>
    document.querySelector("textarea")?.value.includes("문서 선택기"),
  );
  await click("붙여넣기");
  await page.waitForFunction(
    () => document.querySelector("textarea")?.value === "붙여넣기 샘플",
  );
  await click("분석 시작");
  await page.locator(".overview").waitFor();
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.deepEqual(problems, []);
  console.log("APK packaged UI desktop bridge checks passed");
} finally {
  await browser.close();
  server.close();
}
