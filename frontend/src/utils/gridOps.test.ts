import { describe, it, expect } from 'vitest';
import {
  hexToRgbTuple,
  createBlankGrid,
  resizeFrameGrid,
  shiftGrid,
  flipGrid,
  applyManualOutline,
  getMajorityNeighborColor,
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
});
