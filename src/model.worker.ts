import * as ort from "onnxruntime-web/wasm";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { digest, modelHash } from "./hash.js";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: new URL(wasm, location.href).href };
self.onmessage = async ({ data }) => {
  try {
    const bytes = new Uint8Array(181210404);
    let i = 0,
      last = -1;
    const urls =
      import.meta.env.MODE === "static"
        ? [0, 1, 2].map(
            (part) =>
              new URL("../models/smaug.part" + part, self.location.href).href,
          )
        : ["/models/smaug.onnx"];
    for (const url of urls) {
      const r = await fetch(url);
      if (!r.ok || !r.body) throw Error("모델이 설치되지 않았습니다.");
      const stream = r.body.getReader();

      while (true) {
        const { done, value } = await stream.read();
        if (done) break;
        bytes.set(value, i);
        i += value.length;
        const n = Math.floor((i / bytes.length) * 100);
        if (n !== last) {
          self.postMessage({ status: "모델 불러오는 중 · " + n + "%" });
          last = n;
        }
      }
    }
    if (i !== bytes.length || (await digest(bytes)) !== modelHash)
      throw Error("모델 파일 무결성 오류");
    self.postMessage({ status: "기기에서 픽셀 분석 중 · 최대 2분" });
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "disabled",
    });
    const out = await session.run({
      pixels: new ort.Tensor("float32", data, [1, 3, 528, 528]),
    });
    self.postMessage({
      score: 1 / (1 + Math.exp(-Number(out.logits.data[0]))),
    });
    await session.release();
  } catch (e) {
    console.error(e);
    self.postMessage({
      error:
        "시각 모델을 실행하지 못했습니다. 모델 설치와 기기 메모리를 확인하세요.",
    });
  }
};
