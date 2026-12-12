import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, existsSync } from "node:fs";
mkdirSync(".lab", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
try {
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 930 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    console.log("page error", e);
    errors.push(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      console.log(m.text().slice(0, 380));
  });
  page.on("request", (r) => {
    if (r.method() === "POST") errors.push("unexpected POST");
  });
  const click = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .last()
      .click({ timeout: 6000 });
  const wait = async () => {
    await page
      .locator(".overview, .error[role=alert]")
      .first()
      .waitFor({ timeout: 24000 });
    await page.locator(".veil").waitFor({ state: "hidden", timeout: 165000 });
  };
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: ".lab/" + name + ".png", fullPage: true });
  };
  const upload = async (path) => {
    await page.locator("input[type=file]").setInputFiles(path);
    await wait();
  };
  await page.goto(process.env.URL || "http://127.0.0.1:47183");
  await page.waitForLoadState("networkidle");
  await shot("desktop");
  await click("분석 가이드");
  await click("닫기");
  await click("URL 입력");
  await page.getByRole("textbox").fill("http://example.org/bad");
  await click("분석");
  await page.getByRole("alert").waitFor();
  await click("파일로 돌아가기");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "bad.png",
      mimeType: "image/png",
      buffer: Buffer.from("not real"),
    });
  await page
    .getByText(/12MB 이하/)
    .first()
    .waitFor();
  await click("텍스트 분석");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("텍스트 파일 읽기"),
    });
  await page.waitForFunction(
    () => document.querySelector("textarea").value === "텍스트 파일 읽기",
  );
  await page.evaluate(() => navigator.clipboard.writeText("브라우저 붙여넣기"));
  await click("붙여넣기");
  await page.waitForFunction(
    () => document.querySelector("textarea").value === "브라우저 붙여넣기",
  );
  await page
    .locator("textarea")
    .fill(
      "또한 이 도구는 다양한 작업을 정확하게 분석할 수 있습니다. ".repeat(10) +
        "\n다음 문단입니다.",
    );
  await click("분석 시작");
  await wait();
  assert.ok((await page.locator("mark").count()) > 1);
  await shot("text");
  await Promise.all([page.waitForEvent("download"), click("저장")]);
  await click("공유");
  await page.waitForTimeout(350);
  await click("새 분석");
  await click("이미지 분석");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  await click("다크 모드");
  await shot("dark");
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await click("라이트 모드");
  if (existsSync(".lab/C.jpg")) {
    if (process.env.CORS === "1") {
      await click("URL 입력");
      await page
        .getByRole("textbox")
        .fill(
          "https://raw.githubusercontent.com/contentauth/c2pa-rs/main/sdk/tests/fixtures/C.jpg",
        );
      await click("분석");
      await wait();
      assert.match(await page.locator("main").innerText(), /유효 서명/);
      await click("새 분석");
      console.log("HTTPS CORS passed");
    }
    for (const type of ["paste", "drop"]) {
      await page.evaluate((type) => {
        const c = document.createElement("canvas");
        c.width = 90;
        c.height = 90;
        return new Promise((res) =>
          c.toBlob((blob) => {
            const transfer = new DataTransfer();
            transfer.items.add(
              new File([blob], "image.png", { type: "image/png" }),
            );
            if (type === "drop")
              document
                .querySelector(".zone")
                .dispatchEvent(
                  new DragEvent(type, {
                    dataTransfer: transfer,
                    bubbles: true,
                  }),
                );
            else
              window.dispatchEvent(
                new ClipboardEvent(type, { clipboardData: transfer }),
              );
            res(true);
          }),
        );
      }, type);
      await wait();
      assert.match(await page.locator("main").innerText(), /90 × 90/);
      await click("새 분석");
    }
    await upload(".lab/C.jpg");
    await shot("signed");
    assert.match(await page.locator(".engines").innerText(), /유효 서명/);
    await click("새 분석");
    const bytes = (await import("node:fs")).readFileSync(".lab/C.jpg");
    bytes[bytes.length - 120] ^= 1;
    await upload({
      name: "changed.jpg",
      mimeType: "image/jpeg",
      buffer: bytes,
    });
    assert.match(
      await page.locator(".engines").innerText(),
      /검증 실패|검증 불가/,
    );
    await click("새 분석");
    await page.setViewportSize({ width: 1360, height: 950 });
    await upload(".lab/dbreal.jpg");
    assert.match(
      await page.locator(".engines").innerText(),
      /내장 출처 기록 없음/,
    );
    await click("질감 보기");
    await shot("real");
    await click("새 분석");
    await upload(".lab/ddb.png");
    assert.doesNotMatch(
      await page.locator(".engines").innerText(),
      /EXIF 읽기 실패/,
    );
    if (process.env.FAST !== "1") {
      await page.getByText(/기기에서 추가 검사/).click();
      await wait();
      await shot("model");
      console.log("model", await page.locator("meter").getAttribute("value"));
      assert(Number(await page.locator("meter").getAttribute("value")) > 0.9);
      const picture = page.locator(".photo img");
      const cap = await picture.screenshot();
      const compressed = await picture.evaluate((im) => {
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 480;
        c.getContext("2d").drawImage(im, 0, 0, 320, 480);
        return c.toDataURL("image/jpeg", 0.65).split(",")[1];
      });
      for (const [name, buffer] of [
        ["screen.png", cap],
        ["resized.jpg", Buffer.from(compressed, "base64")],
      ]) {
        await click("새 분석");
        await upload({
          name,
          mimeType: name.endsWith("png") ? "image/png" : "image/jpeg",
          buffer,
        });
        await page.getByText(/기기에서 추가 검사/).click();
        await wait();
        assert(await page.locator("meter").count());
        console.log(name, await page.locator("meter").getAttribute("value"));
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("browser checks passed");
} finally {
  await browser.close();
}
