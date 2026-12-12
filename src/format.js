export const limit = 12 * 1024 * 1024;
export function inspect(bytes) {
  if (bytes.length > limit || bytes.length < 24)
    throw Error("12MB 이하의 올바른 이미지 파일을 선택해 주세요.");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const be = (i) => v.getUint32(i);
  const s = (i, n) => String.fromCharCode(...bytes.subarray(i, i + n));
  let w = 0,
    h = 0,
    mime = "";
  const fields = [];
  if (be(0) === 0x89504e47 && be(4) === 0x0d0a1a0a && s(12, 4) === "IHDR") {
    mime = "image/png";
    w = be(16);
    h = be(20);
    for (let i = 8, count = 0; i + 12 <= bytes.length && count++ < 12000;) {
      const size = be(i),
        tag = s(i + 4, 4);
      if (i + 12 + size > bytes.length) break;
      if (tag === "acTL") throw Error("움직이는 이미지는 지원하지 않습니다.");
      if (
        (tag === "tEXt" || tag === "iTXt") &&
        size <= 262144 &&
        fields.length < 6
      )
        fields.push(
          new TextDecoder().decode(bytes.subarray(i + 8, i + 8 + size)),
        );
      i += size + 12;
    }
  } else if (s(0, 4) === "RIFF" && s(8, 4) === "WEBP") {
    mime = "image/webp";
    const t = s(12, 4);
    if (t === "VP8X") {
      if (bytes[20] & 2) throw Error("움직이는 이미지는 지원하지 않습니다.");
      w = 1 + (v.getUint32(24, true) & 0xffffff);
      h = 1 + (v.getUint32(27, true) & 0xffffff);
    } else if (t === "VP8 ") {
      w = v.getUint16(26, true) & 16383;
      h = v.getUint16(28, true) & 16383;
    } else if (t === "VP8L") {
      const n = v.getUint32(21, true);
      w = (n & 16383) + 1;
      h = ((n >> 14) & 16383) + 1;
    }
  } else if (v.getUint16(0) === 0xffd8) {
    mime = "image/jpeg";
    for (let i = 2; i + 9 < bytes.length && bytes[i] === 255;) {
      const marker = bytes[i + 1];
      if (marker === 255) {
        i++;
        continue;
      }
      if (
        [
          192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
        ].includes(marker)
      ) {
        h = v.getUint16(i + 5);
        w = v.getUint16(i + 7);
        break;
      }
      if (marker === 218) break;
      i += 2 + v.getUint16(i + 2);
    }
  }
  if (!w || !h) throw Error("JPG, PNG, WebP 형식의 정지 이미지만 지원합니다.");
  if (w * h > 32000000 || Math.max(w, h) > 16000)
    throw Error("이미지를 3,200만 화소, 한 변 16,000px 이하로 줄여 주세요.");
  return { w, h, mime, fields };
}
