import type CV from '@techstark/opencv-js';
import type { OpenCv, RgbaImage } from '../dewarp/dewarp';

export const COLOR_MODES = ['bw', 'gray', 'color'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

/** Brightness relative to the paper: from here on up it is white, which also hides print shining through. */
const WHITE = 0.86;
/** Brightness relative to the paper: from here on down it is black. */
const BLACK = 0.3;

/** Removes shadows and yellowing by dividing by the local paper color, then stretches the contrast. */
export function enhance(cv: OpenCv, image: RgbaImage, mode: ColorMode): RgbaImage {
  const mats: CV.Mat[] = [];
  const own = <T extends CV.Mat>(m: T) => {
    mats.push(m);
    return m;
  };
  try {
    const { width: w, height: h } = image;
    const source = own(cv.matFromArray(h, w, cv.CV_8UC4, image.data as unknown as number[]));
    const input = own(new cv.Mat());
    cv.cvtColor(source, input, mode === 'color' ? cv.COLOR_RGBA2RGB : cv.COLOR_RGBA2GRAY);

    // Paper color: closing at low resolution removes the print
    const factor = Math.min(1, 500 / Math.max(w, h));
    const paper = own(new cv.Mat());
    cv.resize(input, paper, new cv.Size(Math.round(w * factor), Math.round(h * factor)), 0, 0, cv.INTER_AREA);
    const kernel = own(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(17, 17)));
    cv.morphologyEx(paper, paper, cv.MORPH_CLOSE, kernel);
    cv.GaussianBlur(paper, paper, new cv.Size(0, 0), 5);
    const background = own(new cv.Mat());
    cv.resize(paper, background, new cv.Size(w, h), 0, 0, cv.INTER_LINEAR);

    const ratio = own(new cv.Mat());
    cv.divide(input, background, ratio, 255);

    const blurred = own(new cv.Mat());
    cv.GaussianBlur(ratio, blurred, new cv.Size(0, 0), 1.5);
    cv.addWeighted(ratio, 1.8, blurred, -0.8, 0, ratio);

    const table = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      const v = (i / 255 - BLACK) / (WHITE - BLACK);
      table[i] = mode === 'bw' ? (i / 255 > 0.7 ? 255 : 0) : Math.round(255 * v);
    }
    const out = new Uint8ClampedArray(w * h * 4);
    const data = ratio.data;
    if (mode === 'color') {
      for (let i = 0, j = 0; i < out.length; i += 4, j += 3) {
        const max = Math.max(data[j], data[j + 1], data[j + 2]);
        const min = Math.min(data[j], data[j + 1], data[j + 2]);
        // Red print and markings keep their color, everything else becomes neutral
        const colorful = max - min > 40 && max > 120;
        const neutral = table[(max + min) >> 1];
        for (let k = 0; k < 3; k++) out[i + k] = colorful ? (data[j + k] - 38) * 1.18 : neutral;
        out[i + 3] = 255;
      }
    } else {
      for (let i = 0, j = 0; i < out.length; i += 4, j++) {
        out[i] = out[i + 1] = out[i + 2] = table[data[j]];
        out[i + 3] = 255;
      }
    }
    return { data: out, width: w, height: h };
  } finally {
    for (const m of mats) m.delete();
  }
}
