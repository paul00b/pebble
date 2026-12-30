// The halo around the main button: a small dithered frame drawn once per palette,
// then stretched by CSS (`.glow` in index.css) around a box of any size.

import { noise } from "./math";
import { LUT, onPalette } from "./palette";
import { dither } from "./surface";

const B = 5, N = B * 2 + 4;

function frame(k: number) {
  const cv = document.createElement("canvas"), cx = cv.getContext("2d")!, img = cx.createImageData((cv.width = N), (cv.height = N)), out = new Uint32Array(img.data.buffer);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(Math.max(0, B - x, x - B - 3), Math.max(0, B - y, y - B - 3));
    if (!d) continue;
    const v = Math.max(0, 1 - d / (B + 0.5)) ** 1.5 * (0.9 + 0.35 * noise(k * 3.1, 2)) + dither(x, y + k) * 0.42;
    out[y * N + x] = v > 0.78 ? LUT[8] : v > 0.44 ? LUT[7] : v > 0.2 ? LUT[6] : 0;
  }
  cx.putImageData(img, 0, 0);
  return `url(${cv.toDataURL()})`;
}

export function installGlow() {
  const paint = () => {
    for (let k = 0; k < 3; k++) document.documentElement.style.setProperty(`--glow${k}`, frame(k));
  };
  paint();
  onPalette(paint);
}
