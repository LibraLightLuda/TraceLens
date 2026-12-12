import express from "express";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
const root = process.cwd();
process.chdir(".lab/deploy");
const server = express()
  .use("/TraceLens", express.static("dist"))
  .listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const URL = "http://127.0.0.1:" + server.address().port + "/TraceLens/";
  console.log(
    "Testing packaged dist",
    URL,
    await fetch(URL).then((r) => r.status),
  );
  const child = spawn(process.execPath, [resolve(root, "tests/browser.mjs")], {
    stdio: "inherit",
    env: { ...process.env, URL, CORS: "1" },
    cwd: root,
  });
  const [code] = await once(child, "exit");
  if (code !== 0) throw Error("Browser failed");
} finally {
  server.close();
}
