// Turns the photo into a 40x40 grid of brightness levels (0..6), or -1 for empty background.
import sharp from "sharp";

const N = 40;

export async function photoGrid(file, crop) {
  const { data, info } = await sharp(file)
    .extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size })
    .resize(N, N, { kernel: "mitchell", fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;

  // Soft head-and-shoulders mask: an ellipse around the head plus a neck/collar strip.
  const inside = (x, y) => {
    const u = (x + 0.5) / N;
    const v = (y + 0.5) / N;
    const head = ((u - 0.505) / 0.33) ** 2 + ((v - 0.52) / 0.47) ** 2 <= 1;
    const neck = v > 0.8 && u > 0.3 && u < 0.72;
    return head || neck;
  };

  const lum = new Float32Array(N * N);
  const vals = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * ch;
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      lum[y * N + x] = l;
      if (inside(x, y)) vals.push(l);
    }
  }
  vals.sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.03)];
  const hi = vals[Math.floor(vals.length * 0.97)];

  const cells = new Int8Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (!inside(x, y)) {
        cells[k] = -1;
        continue;
      }
      const t = Math.min(1, Math.max(0, (lum[k] - lo) / (hi - lo)));
      cells[k] = Math.round(Math.pow(t, 0.85) * 6);
    }
  }
  return { size: N, cells };
}
