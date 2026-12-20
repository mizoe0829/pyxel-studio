import { describe, it, expect } from 'vitest';
import {
  hexToRgbTuple,
  createBlankGrid,
  resizeFrameGrid,
  shiftGrid,
  flipGrid,
  applyManualOutline,
  getMajorityNeighborColor,
  extractRectFromGrid,
  clearRectInGrid,
  fillRectInGrid,
  compositeFloatingOntoGrid,
  rotateGrid90,
  rotatePixelsRotSprite,
} from './gridOps';

describe('gridOps utilities', () => {
  it('converts HEX strings to RGB tuples', () => {
    expect(hexToRgbTuple('#FF004D')).toEqual([255, 0, 77]);
    expect(hexToRgbTuple('00e436')).toEqual([0, 228, 54]);
  });

  it('upscales and downscales pixel grids cleanly', () => {
    const small = [
      [1, 2],
      [3, 4],
    ];
    const up = resizeFrameGrid(small, 2, 4);
    expect(up).toEqual([
      [1, 1, 2, 2],
      [1, 1, 2, 2],
      [3, 3, 4, 4],
      [3, 3, 4, 4],
    ]);

    const down = resizeFrameGrid(up, 4, 2);
    expect(down).toEqual(small);
  });

  it('shifts grid pixels without wrapping', () => {
    const g = createBlankGrid(3);
    g[1][1] = 8;
    const shifted = shiftGrid(g, 1, -1);
    expect(shifted[0][2]).toBe(8);
    expect(shifted[1][1]).toBe(0);
  });

  it('flips grid horizontally and vertically', () => {
    const g = [
      [1, 0],
      [2, 3],
    ];
    expect(flipGrid(g, 'h')).toEqual([
      [0, 1],
      [3, 2],
    ]);
    expect(flipGrid(g, 'v')).toEqual([
      [2, 3],
      [1, 0],
    ]);
  });

  it('applies 4-neighbor manual outline around opaque pixels', () => {
    const g = createBlankGrid(5);
    g[2][2] = 8;
    const outlined = applyManualOutline(g, 1);
    expect(outlined[2][2]).toBe(8);
    expect(outlined[1][2]).toBe(1);
    expect(outlined[3][2]).toBe(1);
    expect(outlined[2][1]).toBe(1);
    expect(outlined[2][3]).toBe(1);
    // Diagonals stay transparent
    expect(outlined[1][1]).toBe(0);
  });

  it('finds dominant non-transparent neighbor color different from center', () => {
    const g = [
      [0, 8, 0],
      [8, 7, 8],
      [0, 11, 0],
    ];
    expect(getMajorityNeighborColor(g, 1, 1)).toBe(8);
  });

  it('extracts, clears, fills, and composites floating selections with transparency', () => {
    const g = [
      [1, 2, 0, 0],
      [3, 0, 0, 0],
      [0, 0, 9, 9],
      [0, 0, 9, 9],
    ];
    const rect = { x: 0, y: 0, w: 2, h: 2 };
    const patch = extractRectFromGrid(g, rect);
    expect(patch).toEqual([
      [1, 2],
      [3, 0],
    ]);

    const cleared = clearRectInGrid(g, rect);
    expect(cleared[0][0]).toBe(0);
    expect(cleared[1][0]).toBe(0);
    expect(cleared[2][2]).toBe(9);

    // Composite patch onto (2, 2): transparent 0 at patch[1][1] preserves underlying 9
    const merged = compositeFloatingOntoGrid(cleared, patch, 2, 2);
    expect(merged[2][2]).toBe(1);
    expect(merged[2][3]).toBe(2);
    expect(merged[3][2]).toBe(3);
    expect(merged[3][3]).toBe(9);

    const filled = fillRectInGrid(createBlankGrid(3), { x: 1, y: 1, w: 2, h: 2 }, 5);
    expect(filled).toEqual([
      [0, 0, 0],
      [0, 5, 5],
      [0, 5, 5],
    ]);
  });

  it('rotates grids 90 degrees losslessly and supports arbitrary RotSprite angles', () => {
    const rect = [
      [1, 2, 3],
      [4, 5, 6],
    ];
    const cw = rotateGrid90(rect, 'cw');
    expect(cw).toEqual([
      [4, 1],
      [5, 2],
      [6, 3],
    ]);
    // 4x clockwise returns original
    expect(rotateGrid90(rotateGrid90(rotateGrid90(cw, 'cw'), 'cw'), 'cw')).toEqual(rect);
    // CW then CCW returns original
    expect(rotateGrid90(cw, 'ccw')).toEqual(rect);

    // RotSprite exact multiples match lossless rotation
    expect(rotatePixelsRotSprite(rect, 0)).toEqual(rect);
    expect(rotatePixelsRotSprite(rect, 90)).toEqual(cw);
    expect(rotatePixelsRotSprite(rect, -90)).toEqual(rotateGrid90(rect, 'ccw'));

    // Arbitrary angle (45 deg) produces valid non-empty rotated patch using only original colors
    const bar = [
      [0, 8, 0],
      [0, 8, 0],
      [0, 8, 0],
    ];
    const rot45 = rotatePixelsRotSprite(bar, 45);
    expect(rot45.length).toBeGreaterThanOrEqual(3);
    const flat = rot45.flat();
    expect(flat.some((v) => v === 8)).toBe(true);
    expect(flat.every((v) => v === 0 || v === 8)).toBe(true);
  });
});
