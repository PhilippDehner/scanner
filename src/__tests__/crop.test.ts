import { describe, expect, it } from 'vitest';
import type { RgbaImage } from '../dewarp/dewarp';
import { cropImage, FULL_PAGE, handlePosition, isFullPage, moveHandle } from '../scan/crop';

/** The red channel holds the pixel index. */
function numbered(width: number, height: number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data[i * 4] = i;
  return { data, width, height };
}

const reds = ({ data }: RgbaImage) => [...data].filter((_, i) => i % 4 === 0);

describe('crop', () => {
  it('cuts out the selected pixels', () => {
    const result = cropImage(numbered(4, 4), { left: 0.25, top: 0.5, right: 0.75, bottom: 1 });
    expect([result.width, result.height]).toEqual([2, 2]);
    expect(reds(result)).toEqual([9, 10, 13, 14]);
  });

  it('keeps the image without a crop and at least one pixel with one', () => {
    const image = numbered(4, 4);
    expect(cropImage(image, null)).toBe(image);
    const tiny = cropImage(image, { left: 0.95, top: 0.95, right: 1, bottom: 1 });
    expect(reds(tiny)).toEqual([15]);
  });

  it('moves two sides with a corner and one side with an edge', () => {
    expect(moveHandle(FULL_PAGE, { x: -1, y: 1 }, { x: 0.2, y: 0.7 })).toEqual({ left: 0.2, top: 0, right: 1, bottom: 0.7 });
    expect(moveHandle(FULL_PAGE, { x: 0, y: -1 }, { x: 0.2, y: 0.3 })).toEqual({ ...FULL_PAGE, top: 0.3 });
  });

  it('stays inside the page and does not turn inside out', () => {
    expect(isFullPage(moveHandle(FULL_PAGE, { x: 1, y: 1 }, { x: 3, y: 3 }))).toBe(true);
    const crop = moveHandle({ ...FULL_PAGE, right: 0.5 }, { x: -1, y: 0 }, { x: 0.9, y: 0 });
    expect(crop.left).toBeLessThan(crop.right);
  });

  it('places the handles on the rectangle', () => {
    const crop = { left: 0.25, top: 0, right: 0.75, bottom: 0.5 };
    expect(handlePosition(crop, { x: 0, y: 1 })).toEqual({ x: 0.5, y: 0.5 });
    expect(handlePosition(crop, { x: -1, y: -1 })).toEqual({ x: 0.25, y: 0 });
  });
});
