export type Kind = "image" | "text";
export type Signal =
  | "confirmed"
  | "signed"
  | "metadata"
  | "stat"
  | "pattern"
  | "style"
  | "mixed"
  | "weak"
  | "none"
  | "error"
  | "skipped";
export type Evidence = {
  name: string;
  title: string;
  detail: string;
  signal: Signal;
  model?: string;
  raw?: number;
  ranges?: number[][];
};
export type Segment = { text: string; reasons: string[]; paragraph: number };
export type Report = {
  kind: Kind;
  time: string;
  key: string;
  info: string;
  evidence: Evidence[];
  segments?: Segment[];
  heat?: number[];
};
export const caution =
  "통계적 추정에는 오탐과 누락이 있습니다. 이 결과만으로 사람의 작성 여부나 부정행위를 판단하지 마세요.";
export function verdict({ kind, evidence }: Report) {
  const has = (s: Signal) => evidence.some((x) => x.signal === s);
  const type = kind === "image" ? "생성·편집" : "작성·편집";
  const models = [
    ...new Set(
      evidence
        .filter((x) => x.model)
        .map(
          (x) => (x.signal === "metadata" ? "미검증 표기 · " : "") + x.model,
        ),
    ),
  ];
  const result = (title: string, confidence: string, why: string) => ({
    title,
    confidence,
    why,
    models: models.join(", ") || "식별 근거 부족",
  });
  if (has("confirmed"))
    return result(
      "AI 사용 이력 확인",
      "높음",
      "신뢰된 서명 또는 공식 워터마크에서 AI 사용 신호를 확인했습니다. 전체가 생성되었다는 뜻은 아닙니다.",
    );
  if (has("signed"))
    return result(
      "AI 사용 기록 발견",
      "제한적",
      "서명이 유효하지만 발급 주체의 신뢰까지 확인되지는 않았습니다.",
    );
  if (has("weak") && (has("stat") || has("metadata") || has("mixed")))
    return result(
      "판단 유보",
      "근거 상충",
      "검사 결과가 서로 다릅니다. 원본과 작업 기록을 함께 검토하세요.",
    );
  if (has("mixed"))
    return result(
      "혼합 작성 가능성",
      "제한적",
      "사람과 AI의 문체가 섞인 것으로 추정됩니다. 편집 순서와 작성 주체는 확인할 수 없습니다.",
    );
  if (has("stat") || has("metadata"))
    return result(
      "AI " + type + " 가능성",
      has("stat") &&
        (has("metadata") ||
          evidence.filter((x) => x.signal === "stat").length > 1)
        ? "중간"
        : "제한적",
      has("metadata")
        ? "생성 도구의 흔적이 있습니다. 서명되지 않은 정보는 수정할 수 있습니다."
        : "분류기가 AI와 유사한 특징을 감지했습니다. 통계적 추정이며 출처가 검증된 것은 아닙니다.",
    );
  if (has("style") && !has("weak"))
    return result(
      "AI 문체와 유사한 특징",
      "낮음",
      "연결어와 정형화된 표현이 함께 반복됩니다. 한국어 문체 규칙에 따른 참고 신호이며 실제 AI 사용 여부는 판단을 유보합니다.",
    );
  if (has("pattern"))
    return result(
      "판단 유보",
      "낮음",
      "일부 구간에 반복되거나 달라지는 문체가 있습니다. 사람이 쓴 글에서도 나타나는 특징입니다.",
    );
  return result(
    "판단 유보",
    "근거 부족",
    has("weak")
      ? "분류기의 AI 신호가 약합니다. 사람의 작업임을 보증하지 않습니다."
      : "AI 사용을 판단할 충분한 단서가 없습니다. 신호가 없어도 AI를 사용했을 수 있습니다.",
  );
}
export function annotate(r: Report, text: string, list: Evidence[]) {
  const ranges = list.flatMap((e) => e.ranges || []);
  if (!ranges.length || !r.segments || /[\uD800-\uDFFF]/.test(text))
    return r.segments;
  let cursor = 0;
  return r.segments.map((s) => {
    const start = text.indexOf(s.text, cursor);
    if (start < 0) return s;
    cursor = start + s.text.length;
    if (!ranges.some(([a, b]) => a < cursor && b > start)) return s;
    return { ...s, reasons: [...s.reasons, "Copyleaks 분류 구간과 겹침"] };
  });
}
export function summary(r: Report) {
  const v = verdict(r);
  return [
    "TraceLens · 분석 리포트",
    r.time,
    r.info,
    "SHA-256 " + r.key,
    v.title + " · 신뢰 수준 " + v.confidence,
    v.why,
    "생성 모델  " + v.models,
    ...r.evidence.map((x) => "\n[" + x.name + "] " + x.title + "\n" + x.detail),
    ...(r.segments?.flatMap((s, i) =>
      s.reasons.length
        ? [
            "문단 " +
              s.paragraph +
              " · 전체 문장 " +
              (i + 1) +
              "  " +
              s.reasons.join(", "),
          ]
        : [],
    ) || []),
    "",
    caution,
  ].join("\n");
}
