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
