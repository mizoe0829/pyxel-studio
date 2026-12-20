export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

export function createBlankGrid(size: number): number[][] {
  return Array(size)
    .fill(0)
    .map(() => Array(size).fill(0));
}

export function createBlankFrames(size: number, count = 4): number[][][] {
  return Array(count)
    .fill(0)
    .map(() => createBlankGrid(size));
}

export function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

export function resizeFrameGrid(
  frame: number[][],
  oldSize: number,
  newSize: number
): number[][] {
  if (oldSize === newSize) return cloneGrid(frame);
  const newGrid = createBlankGrid(newSize);
  if (newSize > oldSize) {
    // Pixel-perfect integer upscale
    const factor = Math.round(newSize / oldSize);
    for (let r = 0; r < oldSize; r++) {
      for (let c = 0; c < oldSize; c++) {
        const val = frame[r]?.[c] ?? 0;
        for (let dr = 0; dr < factor; dr++) {
          for (let dc = 0; dc < factor; dc++) {
            if (r * factor + dr < newSize && c * factor + dc < newSize) {
              newGrid[r * factor + dr][c * factor + dc] = val;
            }
          }
        }
      }
    }
  } else {
    // Nearest sampling downscale
    const factor = oldSize / newSize;
    for (let r = 0; r < newSize; r++) {
      for (let c = 0; c < newSize; c++) {
        newGrid[r][c] = frame[Math.floor(r * factor)]?.[Math.floor(c * factor)] ?? 0;
      }
    }
  }
  return newGrid;
}

export function shiftGrid(grid: number[][], dx: number, dy: number): number[][] {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  return Array(h)
    .fill(0)
    .map((_, r) =>
      Array(w)
        .fill(0)
        .map((__, c) => {
          const sr = r - dy;
          const sc = c - dx;
          return sr >= 0 && sr < h && sc >= 0 && sc < w ? grid[sr][sc] : 0;
        })
    );
}

export function flipGrid(grid: number[][], axis: 'h' | 'v'): number[][] {
  if (axis === 'h') {
    return grid.map((row) => [...row].reverse());
  }
  return [...grid].reverse().map((row) => [...row]);
}

export function applyManualOutline(grid: number[][], outlineColor: number): number[][] {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  const color = outlineColor === 0 ? 1 : outlineColor;
  const next = cloneGrid(grid);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (grid[r][c] === 0) {
        const touchesOpaque = dirs.some(([dr, dc]) => {
          const nr = r + dr;
          const nc = c + dc;
          return nr >= 0 && nr < h && nc >= 0 && nc < w && grid[nr][nc] !== 0;
        });
        if (touchesOpaque) {
          next[r][c] = color;
        }
      }
    }
  }
  return next;
}

/**
 * Find the dominant non-transparent neighbor color (4-neighbors prioritized, fallback to 8-neighbors)
 * that differs from the current pixel color. Returns 0 if none exists.
 */
export function getMajorityNeighborColor(grid: number[][], x: number, y: number): number {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  if (y < 0 || y >= h || x < 0 || x >= w) return 0;
  const cur = grid[y][x];

  const countColors = (dirs: [number, number][]) => {
    const counts = new Map<number, number>();
    for (const [dy, dx] of dirs) {
      const ny = y + dy;
      const nx = x + dx;
      if (ny >= 0 && ny < h && nx >= 0 && nx < w) {
        const col = grid[ny][nx];
        if (col > 0 && col !== cur) {
          counts.set(col, (counts.get(col) || 0) + 1);
        }
      }
    }
    let bestCol = 0;
    let bestCount = 0;
    counts.forEach((cnt, col) => {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestCol = col;
      }
    });
    return bestCol;
  };

  const cardinal = countColors([
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]);
  if (cardinal > 0) return cardinal;

  return countColors([
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ]);
}

export interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function extractRectFromGrid(grid: number[][], rect: SelectionRect): number[][] {
  const gh = grid.length;
  const gw = gh > 0 ? grid[0].length : 0;
  const out: number[][] = [];
  for (let r = 0; r < rect.h; r++) {
    const row: number[] = [];
    const sr = rect.y + r;
    for (let c = 0; c < rect.w; c++) {
      const sc = rect.x + c;
      row.push(sr >= 0 && sr < gh && sc >= 0 && sc < gw ? grid[sr][sc] : 0);
    }
    out.push(row);
  }
  return out;
}

export function clearRectInGrid(grid: number[][], rect: SelectionRect): number[][] {
  return fillRectInGrid(grid, rect, 0);
}

export function fillRectInGrid(grid: number[][], rect: SelectionRect, colorIndex: number): number[][] {
  const next = cloneGrid(grid);
  const gh = next.length;
  const gw = gh > 0 ? next[0].length : 0;
  for (let r = 0; r < rect.h; r++) {
    const y = rect.y + r;
    if (y < 0 || y >= gh) continue;
    for (let c = 0; c < rect.w; c++) {
      const x = rect.x + c;
      if (x < 0 || x >= gw) continue;
      next[y][x] = colorIndex;
    }
  }
  return next;
}

/**
 * Composite a floating pixel patch onto baseGrid at (x, y).
 * Transparent pixels (0) in the floating patch preserve underlying baseGrid pixels.
 */
export function compositeFloatingOntoGrid(
  baseGrid: number[][],
  pixels: number[][],
  x: number,
  y: number
): number[][] {
  const next = cloneGrid(baseGrid);
  const gh = next.length;
  const gw = gh > 0 ? next[0].length : 0;
  for (let r = 0; r < pixels.length; r++) {
    const dy = y + r;
    if (dy < 0 || dy >= gh) continue;
    const row = pixels[r];
    for (let c = 0; c < row.length; c++) {
      const dx = x + c;
      if (dx < 0 || dx >= gw) continue;
      const val = row[c];
      if (val !== 0) {
        next[dy][dx] = val;
      }
    }
  }
  return next;
}

/** Lossless 90-degree rotation (supports rectangular patches as well as square grids). */
export function rotateGrid90(grid: number[][], dir: 'cw' | 'ccw'): number[][] {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  if (h === 0 || w === 0) return [];
  const out: number[][] = Array(w)
    .fill(0)
    .map(() => Array(h).fill(0));
  if (dir === 'cw') {
    for (let r = 0; r < w; r++) {
      for (let c = 0; c < h; c++) {
        out[r][c] = grid[h - 1 - c][r];
      }
    }
  } else {
    for (let r = 0; r < w; r++) {
      for (let c = 0; c < h; c++) {
        out[r][c] = grid[c][w - 1 - r];
      }
    }
  }
  return out;
}

/** Single pass of Scale2x (EPX) pixel-art upscaling without inventing new colors. */
function scale2xEPX(grid: number[][]): number[][] {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  const out: number[][] = Array(h * 2)
    .fill(0)
    .map(() => Array(w * 2).fill(0));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = grid[y][x];
      const a = y > 0 ? grid[y - 1][x] : 0;
      const b = x < w - 1 ? grid[y][x + 1] : 0;
      const c = x > 0 ? grid[y][x - 1] : 0;
      const d = y < h - 1 ? grid[y + 1][x] : 0;
      out[y * 2][x * 2] = c === a && c !== d && a !== b ? a : p;
      out[y * 2][x * 2 + 1] = a === b && a !== c && b !== d ? b : p;
      out[y * 2 + 1][x * 2] = d === c && d !== b && c !== a ? c : p;
      out[y * 2 + 1][x * 2 + 1] = b === d && b !== a && d !== c ? d : p;
    }
  }
  return out;
}

/**
 * RotSprite-style pixel-art rotation by arbitrary angle (degrees, clockwise positive).
 * - Exact multiples of 90 deg use lossless rotation.
 * - Arbitrary angles apply 4x Scale2x (EPX) upscaling -> inverse rotation -> crisp sampling.
 */
export function rotatePixelsRotSprite(pixels: number[][], angleDeg: number): number[][] {
  const h = pixels.length;
  const w = h > 0 ? pixels[0].length : 0;
  if (h === 0 || w === 0) return [];

  const norm = ((Math.round(angleDeg * 100) / 100) % 360 + 360) % 360;
  if (norm === 0) return cloneGrid(pixels);
  if (norm === 90) return rotateGrid90(pixels, 'cw');
  if (norm === 180) return flipGrid(flipGrid(pixels, 'h'), 'v');
  if (norm === 270) return rotateGrid90(pixels, 'ccw');

  // 4x EPX upscale (two 2x passes) to preserve clean diagonal pixel-art lines
  const up = scale2xEPX(scale2xEPX(pixels));
  const uh = up.length;
  const uw = up[0].length;

  const rad = (norm * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const outW = Math.max(1, Math.ceil(w * Math.abs(cos) + h * Math.abs(sin)));
  const outH = Math.max(1, Math.ceil(w * Math.abs(sin) + h * Math.abs(cos)));

  const out: number[][] = Array(outH)
    .fill(0)
    .map(() => Array(outW).fill(0));

  const outCx = outW / 2;
  const outCy = outH / 2;
  const upCx = uw / 2;
  const upCy = uh / 2;

  for (let oy = 0; oy < outH; oy++) {
    const dy = oy + 0.5 - outCy;
    for (let ox = 0; ox < outW; ox++) {
      const dx = ox + 0.5 - outCx;
      // Inverse rotate (clockwise positive screen coordinates)
      const sx = (dx * cos + dy * sin) * 4 + upCx;
      const sy = (-dx * sin + dy * cos) * 4 + upCy;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      if (ix >= 0 && ix < uw && iy >= 0 && iy < uh) {
        out[oy][ox] = up[iy][ix];
      }
    }
  }
  return out;
}
