import { GoogleAuth } from "google-auth-library";
const auth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/cloud-platform"],
});
const clean = (s) =>
  typeof s === "string"
    ? s.replace(/[\x00-\x1f\u202a-\u202e]/g, "").slice(0, 80)
    : undefined;
async function post(url, headers, body, signal) {
  const response = await fetch(url, {
    method: "POST",
    headers,
    body,
    signal,
    redirect: "error",
  });
  if (!response.ok) throw Error("upstream " + response.status);
  return response.json();
}
export function openaiResults(d) {
  const list = d.results.filter(
    (r) =>
      ["c2pa", "synthid"].includes(r.type) &&
      ["detected", "not_detected"].includes(r.outcome),
  );
  if (!list.length) throw Error("Invalid results");
  return list.map((r) => {
    const watermark = r.type === "synthid",
      found = r.outcome === "detected";
    if (
      found &&
      !watermark &&
      !["trusted", "valid"].includes(r.validation_state)
    )
      throw Error("Invalid verification");
    return {
      name: watermark ? "OpenAI · SynthID" : "OpenAI · C2PA",
      signal: !found
        ? "none"
        : watermark || r.validation_state === "trusted"
          ? "confirmed"
          : "signed",
      title: found ? "공식 신호 감지" : "지원 신호 미검출",
      model: found ? clean(r.model) : undefined,
      detail: [
        clean(r.issuer),
        clean(r.validation_state),
        clean(r.generated_at),
        "OpenAI 지원 범위에 한정됩니다.",
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });
}
export function verifyResults(d) {
  const level = d.aiGeneratedLikelihood;
  if (!["HIGH", "VERY_HIGH", "MEDIUM", "LOW", "VERY_LOW"].includes(level))
    throw Error("Invalid level");
  const history = d.c2pa
    ?.filter((x) => x.outcome === "VALID_MANIFEST")
    .flatMap((x) => x.manifest?.creationTypes || [])
    .map(clean)
    .slice(0, 4)
    .join(", ");
  return [
    {
      name: "Google Verify AI",
      title: "AI 신호 · " + level,
      signal: level.includes("HIGH")
        ? "stat"
        : level.includes("LOW")
          ? "weak"
          : "none",
      detail:
        "픽셀 기반 통계 등급입니다." + (history ? " C2PA 표기 " + history : ""),
    },
  ];
}
export function gptResults(d) {
  const row = d.documents[0],
    c = row.predicted_class;
  if (!["human", "mixed", "ai"].includes(c)) throw Error("Invalid class");
  return [
    {
      name: "GPTZero",
      title: {
        ai: "AI 작성 추정",
        mixed: "혼합 작성 추정",
        human: "사람 작성 추정",
      }[c],
      signal: c === "ai" ? "stat" : c === "mixed" ? "mixed" : "weak",
      detail:
        "문서 분류 · " +
        (clean(row.confidence_category) || "신뢰 등급 없음") +
        " · 저자나 편집 순서는 특정할 수 없습니다.",
    },
  ];
}
export function copyResults(d) {
  const types = d.results.map((x) => x.classification);
  if (!types.length || types.some((x) => x !== 1 && x !== 2))
    throw Error("Unexpected classification");
  const ai = types.includes(2),
    mixed = ai && types.includes(1);
  const ranges = [];
  for (const row of d.results.filter((r) => r.classification === 2)) {
    for (const hit of row.matches || []) {
      const coords = hit.text?.chars;
      coords?.starts?.forEach((n, i) => {
        const end = n + coords.lengths?.[i];
        if (
          Number.isSafeInteger(n) &&
          Number.isSafeInteger(end) &&
          n >= 0 &&
          end > n &&
          end <= 30000 &&
          ranges.length < 1800
        )
          ranges.push([n, end]);
      });
    }
  }
  return [
    {
      name: "Copyleaks",
      title: mixed ? "혼합 작성 추정" : ai ? "AI 작성 추정" : "사람 작성 추정",
      signal: mixed ? "mixed" : ai ? "stat" : "weak",
      detail:
        "구간 분류 · " +
        (clean(d.modelVersion) || "버전 미제공") +
        " · 분류 결과는 작성 이력을 증명하지 않습니다.",
      ranges,
    },
  ];
}
let login,
  expiry = 0;
async function copyToken(signal) {
  if (!login || Date.now() >= expiry) {
    expiry = Date.now() + 46 * 3600000;
    login = post(
      "https://id.copyleaks.com/v3/account/login/api",
      { "Content-Type": "application/json" },
      JSON.stringify({
        key: process.env.COPYLEAKS_KEY,
        email: process.env.COPYLEAKS_EMAIL,
      }),
      signal,
    )
      .then((r) => {
        if (!r.access_token) throw Error("Authentication error");
        if (Number.isFinite(Date.parse(r[".expires"])))
          expiry = Math.min(expiry, Date.parse(r[".expires"]) - 60000);
        return r.access_token;
      })
      .catch((e) => {
        login = undefined;
        throw e;
      });
  }
  return login;
}
export const providers = {
  copyleaks: {
    kind: "text",
    label: "Copyleaks",
    key: "COPYLEAKS_KEY",
    requires: "COPYLEAKS_EMAIL",
    min: 255,
    async run(bytes, mime, signal) {
      const token = await copyToken(signal);
      return copyResults(
        await post(
          "https://api.copyleaks.com/v2/writer-detector/" +
            crypto.randomUUID() +
            "/check",
          {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          JSON.stringify({ text: bytes.toString("utf8") }),
          signal,
        ),
      );
    },
  },
  openai: {
    kind: "image",
    label: "OpenAI · C2PA / SynthID",
    key: "OPENAI_API_KEY",
    async run(bytes, mime, signal) {
      const body = new FormData();
      body.append(
        "file",
        new Blob([bytes], { type: mime }),
        "image." + mime.split("/")[1],
      );
      return openaiResults(
        await post(
          "https://api.openai.com/v1/content_provenance_checks",
          { Authorization: "Bearer " + process.env.OPENAI_API_KEY },
          body,
          signal,
        ),
      );
    },
  },
  google: {
    kind: "image",
    label: "Google Verify AI",
    key: "VERIFY_PROJECT",
    async run(bytes, mime, signal) {
      const id = process.env.VERIFY_PROJECT;
      if (!/^[a-z0-9-]+$/.test(id)) throw Error("Project format");
      const token = await auth.getAccessToken();
      return verifyResults(
        await post(
          "https://aiplatform.googleapis.com/v1/projects/" +
            id +
            "/locations/global/publishers/google/models/ai-content-detection:detectContent",
          {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          JSON.stringify({
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: mime,
                    data: bytes.toString("base64"),
                  },
                },
              ],
            },
          }),
          signal,
        ),
      );
    },
  },
  gptzero: {
    kind: "text",
    label: "GPTZero",
    key: "GPTZERO_API_KEY",
    async run(bytes, mime, signal) {
      return gptResults(
        await post(
          "https://api.gptzero.me/v2/predict/text",
          {
            "Content-Type": "application/json",
            "x-api-key": process.env.GPTZERO_API_KEY,
          },
          JSON.stringify({ document: bytes.toString("utf8") }),
          signal,
        ),
      );
    },
  },
};
