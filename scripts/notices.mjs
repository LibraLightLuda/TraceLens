import { readFile, readdir, writeFile } from "node:fs/promises";
const paths = [
  "@contentauth/c2pa-web",
  "@contentauth/c2pa-utilities",
  "@contentauth/c2pa-wasm",
  "@contentauth/c2pa-types",
  "@fontsource-variable/noto-sans-kr",
  "exifr",
  "lucide-react",
  "onnxruntime-web",
  "onnxruntime-common",
  "react",
  "react-dom",
  "scheduler",
  "highgain",
  "flatbuffers",
  "protobufjs",
  "long",
  "guid-typescript",
];
let txt =
  "TraceLens third-party notices\n\nSmaug AI Image Detector by Abacus.AI. ONNX conversion by 21amd21 (Apache-2.0, see /models/LICENSE.txt).\nEnglish classifier trained with nakas/gpttrace-text-train permissive subset. See docs/RESEARCH.md.\nC2PA Trust List from c2pa-org/conformance-public.\n";
for (const name of paths) {
  const root = "node_modules/" + name + "/";
  const files = await readdir(root).catch(() => []);
  const file = files.find((n) => /^(licen[cs]e|OFL)(\.(txt|md))?$/i.test(n));
  if (file) txt += "\n\n" + name + "\n" + (await readFile(root + file, "utf8"));
  else console.log("Check license", name);
}
await writeFile("public/NOTICE.txt", txt);
