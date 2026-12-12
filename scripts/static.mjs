// Keep the Android and local server bundles intact. Only split the static site model.
import { readFile, writeFile, unlink } from "node:fs/promises";
import { digest, modelHash } from "../src/hash.js";
const dir = ".lab/site/models";
const model = await readFile(dir + "/smaug.onnx");
if ((await digest(model)) !== modelHash) throw Error("Invalid static model");
const size = Math.ceil(model.length / 3);
for (let i = 0; i < 3; i++)
  await writeFile(
    dir + "/smaug.part" + i,
    model.subarray(i * size, (i + 1) * size),
  );
await unlink(dir + "/smaug.onnx");
