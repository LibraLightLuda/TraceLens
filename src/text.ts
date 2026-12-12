import { features, stats } from "./style";
import en from "./english.json";
import type { Evidence, Report, Segment } from "./core";
type Branch = number | [number, number, Branch, Branch];
function vote(x: number[], branch: Branch): number {
  if (typeof branch === "number") return branch;
  return vote(x, branch[Math.fround(x[branch[0]]) <= branch[1] ? 2 : 3]);
}
export function english(t: string) {
  const x = features(t);
  const z = (en.trees as unknown as Branch[]).reduce<number>(
    (s, b) => s + vote(x, b),
    en.bias,
  );
  return 1 / (1 + Math.exp(-z));
}
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
function split(t: string) {
  const segments: Segment[] = [];
  const tokenizer = new Intl.Segmenter("ko", { granularity: "sentence" });
  let p = 0;
  for (const line of t.split(/\r?\n/)) {
    if (!line.trim()) continue;
    p++;
    for (const x of tokenizer.segment(line))
      segments.push({ paragraph: p, text: x.segment, reasons: [] });
  }
  return segments;
}
const lead =
  /^(?:또한|더불어|따라서|이러한|결론적으로|이를 통해|요약하자면|첫째|둘째|셋째|나아가|마지막으로|in conclusion|moreover|furthermore|additionally|consequently|firstly|secondly|finally|in summary|therefore|overall)(?:[\s,]|$)/i;
const ending =
  /(?:습니다|ㅂ니다|입니다|합니다|됩니다|있다|한다|된다|것이다|있습니다|수 있습니다|중요합니다|필요합니다)[.!?]*$/;
export function analyzeText(t: string, key: string): Report {
  const segments = split(t);
  const meaningful = segments.filter((x) => words(x.text).length >= 3);
  const toks = words(t);
  if (!toks.length) throw new Error("분석할 단어나 문장을 입력해 주세요.");
  if (segments.length > 1800)
    throw new Error("문장이 너무 많습니다. 1,800문장 이하로 나누어 주세요.");
  const letters = t.match(/\p{L}/gu)?.length || 1;
  const ko = (t.match(/\p{Script=Hangul}/gu)?.length || 0) / letters > 0.45;
  const latin = (t.match(/[a-z]/gi)?.length || 0) / letters > 0.88;
  const enText =
    !ko &&
    latin &&
    (t.match(
      /\b(the|of|to|and|in|with|this|it|that|is|an|a|for|you|my|we|are|as|on|was|i|at|by|have|from)\b/gi,
    )?.length || 0) >=
      toks.length * 0.07;
  const enough = meaningful.length >= 4 && toks.length >= (ko ? 45 : 85);
  const labels = ko ? "한국어" : enText ? "영어 추정" : "기타·혼합 언어";
  const counts = new Map<string, number>();
  const starts = meaningful.map((x) => words(x.text).slice(0, 2).join(" "));
  for (const w of starts) counts.set(w, (counts.get(w) || 0) + 1);
  const lengths = stats(meaningful.map((x) => words(x.text).length));
  const pMap = new Map<number, Segment[]>();
  for (const x of segments) {
    if (!pMap.has(x.paragraph)) pMap.set(x.paragraph, []);
    pMap.get(x.paragraph)!.push(x);
  }
  const paragraphs = [...pMap.values()];
  const leads = meaningful.filter((x) => lead.test(x.text.trim())).length;
  const ends = meaningful.map((x) =>
    x.text
      .trim()
      .match(ending)?.[0]
      ?.replace(/[.!?]+$/, ""),
  );
  let changes = 0;
  if (enough) {
    meaningful.forEach((x, i) => {
      const signals = [];
      if (counts.get(starts[i])! >= 3) signals.push("도입부 반복");
      if (leads >= 3 && lead.test(x.text.trim())) signals.push("연결어 나열");
      if (ends[i] && ends.filter((y) => y === ends[i]).length >= 4)
        signals.push("종결 표현 반복");
      if (lengths.cv < 0.22) signals.push("문장 길이 균일");
      if (signals.length >= 2) x.reasons.push(...signals);
    });
    let prev: { len: number; formal: number } | undefined;
    for (const p of paragraphs) {
      const txt = p.map((x) => x.text).join("");
      if (p.length < 3 || words(txt).length < 28) continue;
      const len = words(txt).length / p.length;
      const formal =
        p.filter((x) => /니다[.!?]*$/.test(x.text.trim())).length / p.length;
      if (
        prev &&
        (Math.max(prev.len / len, len / prev.len) > 2.3 ||
          (ko && Math.abs(formal - prev.formal) > 0.74))
      ) {
        changes++;
        p[0].reasons.push("이전 문단과 문체 변화");
      }
      if (enText && words(txt).length >= 85 && english(txt) >= 0.9)
        p.forEach((x) => x.reasons.push("문단 분류기 신호"));
      prev = { len, formal };
    }
  }
  const evidence: Evidence[] = [];
  const flagged = segments.filter((x) => x.reasons.length).length;
  if (ko && enough) {
    const matches = meaningful.filter((x) => x.reasons.length >= 2);
    const repeated = new Set(matches.map((x) => x.text.trim())).size;
    const formula = meaningful.filter((x) =>
      /(?:할 수 있습니다|것입니다|중요합니다|필요합니다|기여합니다|도움이 됩니다|기대됩니다)[.!?]*$/.test(
        x.text.trim(),
      ),
    ).length;
    const strong =
      (repeated >= 3 &&
        leads >= 3 &&
        matches.length >= meaningful.length * 0.2) ||
      (leads >= 3 && formula >= 4 && formula >= meaningful.length * 0.3);
    evidence.push({
      name: "한국어 문체 규칙 · 실험적",
      title: strong ? "AI 문체 유사 신호" : "뚜렷한 조합 없음",
      signal: strong ? "style" : "none",
      detail:
        "연결어 도입 " +
        leads +
        "회, 정형화된 종결 " +
        formula +
        "회, 복수 특징이 겹친 서로 다른 문장 " +
        repeated +
        "개. 규칙 기반 비교로, 보도자료나 안내문에서도 나타납니다.",
    });
  }
  if (enText && enough) {
    const raw = english(t);
    evidence.push({
      name: "영어 문체 분류기",
      raw,
      signal: raw >= 0.9 ? "stat" : raw <= 0.1 ? "weak" : "none",
      title:
        raw >= 0.9 ? "강한 AI 신호" : raw <= 0.1 ? "약한 AI 신호" : "불확실",
      detail:
        "모델 점수 " +
        raw.toFixed(3) +
        " / 1 · 문장 길이, 기능어, 구두점 등으로 학습한 분류기의 출력입니다. 실제 작성 확률이 아닙니다.",
    });
  } else
    evidence.push({
      name: "분류기 적용 범위",
      signal: "skipped",
      title: !enough
        ? "분량 부족"
        : ko
          ? "한국어 문체 검사"
          : "다국어 기초 검사",
      detail: !enough
        ? "3단어 이상 문장 4개와 한국어 45어절 또는 기타 언어 85단어 이상을 권장합니다."
        : "영어 학습 모델은 적용하지 않았습니다. 문체 통계만으로는 AI 작성 여부를 구별하기 어렵습니다.",
    });
  evidence.push(
    {
      name: "문장 패턴",
      signal: flagged ? "pattern" : "none",
      title: "검토할 문장 " + flagged + "개",
      detail:
        "문장당 평균 " +
        lengths.mean.toFixed(1) +
        "어절 · 연결어로 시작한 문장 " +
        leads +
        "개 · 2회 이상 반복한 도입부 " +
        [...counts.values()].filter((n) => n >= 2).length +
        "종. 반복과 규칙성이 함께 나타나는지 살핍니다.",
    },
    {
      name: "어휘와 문단 비교",
      signal: changes ? "pattern" : "none",
      title: "문체 변화 " + changes + "곳",
      detail:
        "서로 다른 어휘 " +
        new Set(toks).size +
        "개 / 전체 " +
        toks.length +
        "개 · 충분히 긴 문단끼리 문장 길이와 한국어 종결 방식의 변화를 비교합니다. 공동 편집의 증거로 볼 수 없습니다.",
    },
  );
  return {
    kind: "text",
    time: new Date().toISOString(),
    info:
      labels +
      " · " +
      paragraphs.length +
      "문단 · " +
      segments.length +
      "문장 · " +
      t.length.toLocaleString() +
      "자",
    key,
    segments,
    evidence,
  };
}
