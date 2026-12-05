/**
 * Pixel dimensions, read from the file's own header.
 *
 * Next's `<Image>` needs width and height to reserve space before the picture
 * loads. Rather than add an image library for four numbers, this reads the few
 * bytes each format puts them in. Anything unrecognised — video, PDF, an exotic
 * format — returns null, which is stored as null and simply means "unknown".
 */
export interface Dimensions {
  width: number;
  height: number;
}

export function readDimensions(bytes: Uint8Array): Dimensions | null {
  return png(bytes) ?? gif(bytes) ?? webp(bytes) ?? jpeg(bytes);
}

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function png(bytes: Uint8Array): Dimensions | null {
  // 89 50 4E 47, then an IHDR chunk whose 8 bytes at offset 16 are the size.
  if (bytes.length < 24) return null;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return null;
  const data = view(bytes);
  return { width: data.getUint32(16), height: data.getUint32(20) };
}

function gif(bytes: Uint8Array): Dimensions | null {
  if (bytes.length < 10) return null;
  if (bytes[0] !== 0x47 || bytes[1] !== 0x49 || bytes[2] !== 0x46) return null;
  const data = view(bytes);
  // Little-endian, unlike every other format here.
  return { width: data.getUint16(6, true), height: data.getUint16(8, true) };
}

function webp(bytes: Uint8Array): Dimensions | null {
  if (bytes.length < 30) return null;
  const tag = String.fromCharCode(...bytes.slice(0, 4));
  const kind = String.fromCharCode(...bytes.slice(8, 12));
  if (tag !== "RIFF" || kind !== "WEBP") return null;

  const format = String.fromCharCode(...bytes.slice(12, 16));
  const data = view(bytes);

  if (format === "VP8 ") {
    return { width: data.getUint16(26, true) & 0x3fff, height: data.getUint16(28, true) & 0x3fff };
  }
  if (format === "VP8L") {
    const packed = data.getUint32(21, true);
    return { width: (packed & 0x3fff) + 1, height: ((packed >> 14) & 0x3fff) + 1 };
  }
  if (format === "VP8X") {
    const w = bytes[24] | (bytes[25] << 8) | (bytes[26] << 16);
    const h = bytes[27] | (bytes[28] << 8) | (bytes[29] << 16);
    return { width: w + 1, height: h + 1 };
  }
  return null;
}

function jpeg(bytes: Uint8Array): Dimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const data = view(bytes);

  /* Walk the marker segments to the start-of-frame, which carries the size.
     Everything before it is metadata of unpredictable length, so the segment
     lengths have to be followed rather than guessed at. */
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++; // Padding between segments is legal.
      continue;
    }
    const marker = bytes[offset + 1];
    // SOF0–SOF15, excluding the four that are not start-of-frame markers.
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      return { height: data.getUint16(offset + 5), width: data.getUint16(offset + 7) };
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2; // Standalone markers carry no length.
      continue;
    }
    offset += 2 + data.getUint16(offset + 2);
  }
  return null;
}
