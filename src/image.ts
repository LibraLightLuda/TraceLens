import { predict } from "./android";
import { createC2pa, Reader, Context } from "@contentauth/c2pa-web";
import wasmSrc from "@contentauth/c2pa-web/resources/c2pa.wasm?url";
import trust from "./trust.txt?raw";
import exifr from "exifr";
import type { Evidence, Report } from "./core";
import { inspect } from "./format";
type Status = (message: string) => void;
const plain = (x: unknown) =>
  typeof x === "string"
    ? x.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, " ").slice(0, 90)
    : "";
export function describeActions(
  actions: { action?: string; digitalSourceType?: string }[],
) {
  const ai = actions.filter(
    (x) =>
      typeof x?.digitalSourceType === "string" &&
      /^https?:\/\/cv\.iptc\.org\/newscodes\/digitalsourcetype\/(trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia)$/i.test(
        x.digitalSourceType,
      ),
  );
  if (
    ai.some(
      (x) =>
        x.action === "c2pa.edited" || /composite/i.test(x.digitalSourceType!),
    )
  )
    return "AI 편집·합성";
  return ai.length ? "AI 생성" : "";
}
async function checkSignature(file: Blob): Promise<Evidence> {
  const name = "C2PA · 디지털 서명";
  const sdk = await createC2pa({ wasmSrc });
  const timer = setTimeout(() => sdk.dispose(), 15000);
  try {
    const r = await Reader.fromBlob(
      sdk,
      file.type,
      file,
      new Context({
        verify: {
          verifyTrust: true,
          verifyAfterReading: true,
          remoteManifestFetch: false,
          ocspFetch: false,
        },
        trust: { trustAnchors: trust },
      }),
    );
    if (!r)
      return {
        name,
        title: "내장 출처 기록 없음",
        detail: "원본이 아니거나 내보내는 과정에서 기록이 제거될 수 있습니다.",
        signal: "none",
      };
    const store = await r.manifestStore();
    await r.free();
    const m = store.manifests?.[store.active_manifest || ""];
    const state = store.validation_state;
    const ok = state === "Trusted" || state === "Valid";
    const ai = describeActions(
      (m?.assertions || [])
        .filter((x) => /^c2pa\.actions(\.v\d+)?$/.test(x.label))
        .flatMap((x) => (x.data as { actions?: [] })?.actions || []),
    );
    const actor = plain(
      m?.signature_info?.common_name || m?.signature_info?.issuer,
    );
    const detail = [
      actor && "서명자 표기 " + actor,
      m?.signature_info?.alg,
      ai ? ai + " 선언" : "활성 기록에서 AI 사용 선언을 확인하지 못했습니다.",
      !ok && "무결성과 신뢰 여부를 확인할 수 없어 판정에서 제외했습니다.",
      ...(store.validation_status || []).map((x) => x.code).slice(0, 3),
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      name,
      title:
        state === "Trusted"
          ? "신뢰 목록 검증 완료"
          : state === "Valid"
            ? "유효 서명 · 서명자 신뢰 미확인"
            : "검증 실패",
      detail,
      signal:
        !ok || !ai ? "none" : state === "Trusted" ? "confirmed" : "signed",
    };
  } finally {
    clearTimeout(timer);
    sdk.dispose();
  }
}
export function metadata(
  fields: string[],
  tags: Record<string, unknown> = {},
): Evidence {
  const software = plain(tags.Software || tags.CreatorTool);
  const camera = [plain(tags.Make), plain(tags.Model)]
    .filter(Boolean)
    .join(" ");
  const txt = [
    software,
    ...fields.filter((x) =>
      /^(software|parameters|prompt|workflow|description|comment)\0/i.test(x),
    ),
    plain(tags.ImageDescription),
    plain(tags.UserComment),
  ].join("\n");
  const generator = [
    software,
    ...fields.filter((x) => /^software\0/i.test(x)),
  ].join(" ");
  const tool = generator.match(
    /\b(stable diffusion(?: xl)?|comfyui|midjourney|dall[· -]?e(?: [23])?|adobe firefly|novelai|automatic1111|gpt-image[-\d.]*|flux\.\d[\w-]*|imagen [34])\b/i,
  )?.[1];
  const workflow =
    /steps:\s*\d+,[^\n]{0,350}sampler:|["']class_type["']\s*:\s*["'](KSampler|CheckpointLoaderSimple)/i.test(
      txt,
    );
  const model = plain(
    (workflow && txt.match(/\bModel:\s*([a-z\d_.-]{1,65})(?:,|\n|$)/i)?.[1]) ||
      (/^(gpt-image|flux|imagen|stable diffusion|dall)/i.test(tool || "")
        ? tool
        : ""),
  );
  const name = "EXIF · 생성 도구";
  return {
    name,
    title:
      tool || workflow
        ? "생성 도구 관련 표기"
        : camera || software
          ? "기기·소프트웨어 정보"
          : "관련 표기 없음",
    model: tool || workflow ? model : undefined,
    signal: tool || workflow ? "metadata" : "none",
    detail: [
      camera && "기기 " + camera,
      software && "도구 " + software,
      tool && "키워드 " + tool,
      workflow && "생성 매개변수 형식 발견",
      "서명되지 않은 표기와 프롬프트의 단어는 실제 사용 도구와 다를 수 있습니다.",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
export function raster(im: ImageBitmap, size: number, crop: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  const { width: w, height: h } = im;
  const min = Math.min(w, h),
    side = (size * min) / Math.min(576, Math.max(528, min));
  if (crop)
    ctx.drawImage(
      im,
      (w - side) / 2,
      (h - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
  else ctx.drawImage(im, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
}
function texture(im: ImageBitmap) {
  const rgb = raster(im, 320, false),
    heat = Array<number>(64).fill(0);
  const gray = (i: number) =>
    0.299 * rgb[i * 4] + 0.587 * rgb[i * 4 + 1] + 0.114 * rgb[i * 4 + 2];
  for (let y = 1; y < 319; y++)
    for (let x = 1; x < 319; x++) {
      const i = y * 320 + x;
      heat[Math.floor(y / 40) * 8 + Math.floor(x / 40)] +=
        Math.abs(
          4 * gray(i) -
            gray(i + 1) -
            gray(i - 1) -
            gray(i + 320) -
            gray(i - 320),
        ) / 1600;
    }
  return heat;
}
export async function analyzeImage(
  bytes: Uint8Array<ArrayBuffer>,
  key: string,
  status: Status,
): Promise<Report> {
  const { mime, fields } = inspect(bytes);
  const file = new Blob([bytes], { type: mime });
  const im = await createImageBitmap(file).catch(() => {
    throw Error("이미지를 디코딩할 수 없습니다. 파일 손상을 확인해 주세요.");
  });
  const { width, height } = im;
  const heat = texture(im);
  im.close();
  status("출처와 디지털 서명 검증 중");
  const signature = await Promise.race([
    checkSignature(file),
    new Promise<never>((_, reject) => setTimeout(reject, 17000)),
  ]).catch((): Evidence => ({
    name: "C2PA · 디지털 서명",
    signal: "error",
    title: "검증 불가",
    detail: "출처 기록을 읽을 수 없거나 검증 시간이 초과되었습니다.",
  }));
  let exif: Blob | undefined = file;
  if (mime === "image/webp") {
    exif = undefined;
    const data = new DataView(bytes.buffer);
    for (let i = 12; i + 8 <= bytes.length;) {
      const n = data.getUint32(i + 4, true);
      if (
        data.getUint32(i) === 0x45584946 &&
        i + 12 <= bytes.length &&
        i + 8 + n <= bytes.length
      ) {
        const start = i + 8 + (data.getUint32(i + 8) === 0x45786966 ? 6 : 0);
        exif = file.slice(start, i + 8 + n);
        break;
      }
      i += 8 + n + (n % 2);
    }
  }
  const tags = exif
    ? await exifr
        .parse(exif, {
          pick: [
            "Make",
            "Model",
            "Software",
            "ImageDescription",
            "UserComment",
            "CreatorTool",
          ],
          xmp: true,
          gps: false,
        })
        .catch(() => null)
    : undefined;
  const meta = metadata(fields, tags || {});
  if (tags === null && meta.signal === "none") {
    meta.title = "EXIF 읽기 실패";
    meta.signal = "error";
  }
  const evidence: Evidence[] = [
    signature,
    meta,
    {
      name: "픽셀 질감",
      title: "64개 구역 비교",
      signal: "none",
      detail:
        "밝기 변화량 " +
        Math.min(...heat).toFixed(1) +
        " ~ " +
        Math.max(...heat).toFixed(1) +
        " · 윤곽, 압축, 배경 흐림도 차이를 만듭니다. 이 값은 AI 판정에 가산하지 않습니다.",
    },
    {
      name: "Smaug · 시각 분류기",
      signal: "skipped",
      title: "선택 검사",
      detail: "픽셀 기반 모델은 메타데이터가 없어도 실행할 수 있습니다.",
    },
    {
      name: "비가시 워터마크",
      signal: "skipped",
      title: "검사하지 않음",
      detail: "SynthID는 공식 검증 서비스가 필요합니다.",
    },
  ];
  return {
    key,
    kind: "image",
    time: new Date().toISOString(),
    heat,
    evidence,
    info:
      mime.split("/")[1].toUpperCase() +
      " · " +
      width +
      " × " +
      height +
      " px · " +
      (bytes.length / 1024 / 1024).toFixed(2) +
      " MB",
  };
}
export async function visual(file: Blob, status: Status): Promise<Evidence> {
  const im = await createImageBitmap(file);
  const small = Math.min(im.width, im.height) < 256;
  const rgb = raster(im, 528, true);
  im.close();
  let score = await predict(rgb, status);
  if (score === undefined) {
    const arr = new Float32Array(3 * 528 * 528);
    for (let i = 0; i < 528 * 528; i++)
      for (let c = 0; c < 3; c++) arr[c * 528 * 528 + i] = rgb[4 * i + c] / 255;
    const worker = new Worker(new URL("./model.worker.ts", import.meta.url), {
      type: "module",
    });

    try {
      score = await new Promise<number>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("분석 시간이 초과되었습니다.")),
          150000,
        );
        worker.onerror = () => {
          clearTimeout(timeout);
          reject(Error("모델 실행 실패"));
        };
        worker.onmessage = ({ data }) => {
          if (data.status) {
            status(data.status);
            return;
          }
          clearTimeout(timeout);
          if (!Number.isFinite(data.score))
            reject(Error(data.error || "모델 실행 실패"));
          else resolve(data.score);
        };
        worker.postMessage(arr, [arr.buffer]);
      });
    } finally {
      worker.terminate();
    }
  }
  return {
    name: "Smaug · 시각 분류기",
    raw: score,
    title: small
      ? "해상도 부족"
      : score >= 0.9
        ? "강한 AI 신호"
        : score <= 0.1
          ? "약한 AI 신호"
          : "불확실",
    signal: small
      ? "none"
      : score >= 0.9
        ? "stat"
        : score <= 0.1
          ? "weak"
          : "none",
    detail:
      "모델 점수 " +
      score.toFixed(3) +
      " / 1 · 중앙 한 구역만 검사했습니다. 실제 확률과 다르며 가장자리 편집과 작은 합성은 놓치기 쉽습니다.",
  };
}
