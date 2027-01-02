// PNG safety check without decoding: the chunk layout must be well-formed and the declared size small enough
// that a PDF library can decode it without allocating gigabytes (audit finding X-39e8b35896).
export const PNG_MAX_SIDE = 4096;
export const PNG_MAX_PIXELS = 12_000_000;

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Width and height when the PNG is well-formed and within the limits, else null. */
export function safePng(buf: Uint8Array, maxSide = PNG_MAX_SIDE, maxPixels = PNG_MAX_PIXELS): { width: number; height: number } | null {
  if (buf.length < 45 || !SIG.every((b, i) => buf[i] === b)) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const type = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (dv.getUint32(8) !== 13 || type(12) !== "IHDR") return null;
  const width = dv.getUint32(16), height = dv.getUint32(20);
  if (!width || !height || width > maxSide || height > maxSide || width * height > maxPixels) return null;
  // Walk every chunk: each length must fit in the file, and the file must end with IEND.
  let o = 8, idat = false;
  while (o + 12 <= buf.length) {
    const len = dv.getUint32(o), t = type(o + 4);
    if (len > buf.length - o - 12) return null;
    if (t === "IDAT") idat = true;
    if (t === "IEND") return idat ? { width, height } : null;
    o += 12 + len;
  }
  return null;
}
