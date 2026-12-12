// Injected only in the packaged WebView at the exact appassets origin.
declare global {
  interface Window {
    TraceAndroid?: { postMessage: (v: string | ArrayBuffer) => void };
    TraceLensReceive?: (type: string, value: string) => void;
    TraceLensBack?: () => boolean;
  }
}
export const mobile = !!window.TraceAndroid;
export const apiBase =
  mobile &&
  /^https:\/\/[\w.-]+(:\d+)?$/.test(
    import.meta.env.VITE_TRACELENS_ANDROID_API || "",
  )
    ? String(import.meta.env.VITE_TRACELENS_ANDROID_API)
    : "";
export function send(action: string, text = "") {
  window.TraceAndroid?.postMessage(JSON.stringify({ action, text }));
}
let nativeAvailable = false;
let result: ((n: number | undefined) => void) | undefined;
export function receive(type: string, value: string) {
  if (type === "ready") nativeAvailable = value === "native";
  if (type === "score" || type === "visionError") {
    const n = Number(value);
    result?.(
      type === "score" &&
        value.length > 0 &&
        Number.isFinite(n) &&
        n >= 0 &&
        n <= 1
        ? n
        : undefined,
    );
  }
}
export async function predict(
  pixels: Uint8ClampedArray,
  stage: (s: string) => void,
): Promise<number | undefined> {
  if (!nativeAvailable || !window.TraceAndroid || result) return;
  const bytes = new Uint8Array((pixels.length / 4) * 3);
  for (let i = 0, j = 0; i < pixels.length; i += 4) {
    bytes[j++] = pixels[i];
    bytes[j++] = pixels[i + 1];
    bytes[j++] = pixels[i + 2];
  }
  stage("Android 기기에서 시각 모델 분석 중");
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      result = undefined;
      nativeAvailable = false;
      reject(Error("기기 분석 시간이 초과되었습니다."));
    }, 180000);
    result = (score) => {
      clearTimeout(timer);
      result = undefined;
      resolve(score);
    };
    try {
      window.TraceAndroid!.postMessage(bytes.buffer);
    } catch {
      result(undefined);
    }
  });
}
