export function stats(nums: number[]) {
  const mean = nums.reduce((s, x) => s + x, 0) / (nums.length || 1);
  return {
    mean,
    cv:
      Math.sqrt(
        nums.reduce((s, x) => s + (x - mean) ** 2, 0) / (nums.length || 1),
      ) / (mean || 1),
  };
}
const distinct = (xs: string[]) => new Set(xs).size / (xs.length || 1);
const functionWords =
  "the a of and as with on in by for to is it its he she you i they we an at from into through while that this their can have has which not are also be or my when but if will these more all was could however such just about so here between had what there using one".split(
    " ",
  );
export function features(input: string) {
  const t = input.toLowerCase();
  const words = t.match(/[\p{L}\p{N}]+/gu) || ([] as string[]);
  const n = words.length || 1;
  const tokens = new Map<string, number>();
  for (const w of words) tokens.set(w, (tokens.get(w) || 0) + 1);
  const wl = stats(words.map((w) => w.length));
  const lines = t
    .split(/[.!?]+(?:\s+|$)/u)
    .map((x) => x.trim())
    .filter(Boolean);
  const sl = stats(lines.map((x) => x.split(/\s+/).length));
  const grams = words.slice(1).map((w, i) => words[i] + " " + w);
  let sliding = 0,
    count = 0;
  for (let i = 0; i + 40 <= n; i += 10) {
    sliding += distinct(words.slice(i, i + 40));
    count++;
  }
  return [
    wl.mean,
    wl.cv,
    sl.mean,
    sl.cv,
    sliding / (count || 1),
    distinct(lines.map((x) => x.split(/\s/, 1)[0])),
    distinct(grams),
    distinct(words),
    ...Array.from(
      { length: 12 },
      (_, i) => words.filter((w) => w.length === i + 1).length / n,
    ),
    ...Array.from(",.?!:;()-–—\"'’1234567890/\n*#").map(
      (c) => t.split(c).length / n - 1 / n,
    ),
    ...functionWords.map((w) => (tokens.get(w) || 0) / n),
  ];
}
