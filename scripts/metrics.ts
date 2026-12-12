import { analyzeText, english } from "../src/text";
import { verdict } from "../src/core";
import fs from "node:fs";
const rows = JSON.parse(fs.readFileSync(".lab/data.json", "utf8"));
const summary: Record<string, number[]> = {};
for (const [g, y, m, t] of rows) {
  if (g === "train") continue;
  const r = analyzeText(t, "");
  for (const key of [g + y, ...(g === "test" && y ? [m] : [])]) {
    const vals = (summary[key] ??= [0, 0, 0, 0, 0]);
    vals[0]++;
    if (r.evidence.some((x) => x.signal === "skipped")) vals[1]++;
    if (
      verdict(r).title.includes("가능성") ||
      verdict(r).title.includes("유사한 특징")
    )
      vals[2]++;
    if (r.segments!.some((s) => s.reasons.length)) vals[3]++;
    if (r.evidence[0].signal === "weak") vals[4]++;
  }
}
console.log(summary);
const images = JSON.parse(fs.readFileSync(".lab/vision.json", "utf8"));
const counts: Record<string, number[]> = {};
for (const { src, model, score } of images) {
  for (const k of [src, src + " " + model]) {
    const vals = (counts[k] ??= [0, 0, 0]);
    vals[0]++;
    if (score >= 0.9) vals[1]++;
    if (score <= 0.1) vals[2]++;
  }
}
console.log(counts);
fs.writeFileSync(
  "docs/metrics.json",
  JSON.stringify({ summary, counts }, null, 2),
);
