import fs from "node:fs";
import { features } from "../src/style";
const data = JSON.parse(fs.readFileSync(".lab/data.json", "utf8"));
fs.writeFileSync(
  ".lab/features.json",
  JSON.stringify(
    data.map(([g, y, m, t]: [string, number, string, string]) => [
      g,
      y,
      m,
      features(t),
    ]),
  ),
);
