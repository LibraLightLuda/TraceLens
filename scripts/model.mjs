import { readFile, writeFile, mkdir } from "node:fs/promises";
import { digest, modelHash } from "../src/hash.js";
const path = "public/models/smaug.onnx";
await mkdir("public/models", { recursive: true });
if (
  (await readFile(path)
    .then(digest)
    .catch(() => null)) !== modelHash
) {
  const r = await fetch(
    "https://huggingface.co/21amd21/smaug-ai-image-detector-web/resolve/1f7d2da952f86543c6c878450ee8fc82750bd14d/model.onnx",
  );
  const data = await r.bytes();
  if (!r.ok || (await digest(data)) !== modelHash)
    throw Error("Smaug checksum failed");
  await writeFile(path, data);
}
console.log("Smaug SHA-256 verified");
