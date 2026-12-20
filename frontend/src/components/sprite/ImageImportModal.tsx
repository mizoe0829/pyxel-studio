import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  Image as ImageIcon,
  Sparkles,
  Layers,
  Sliders,
  Check,
  Wand2,
  Move,
  RotateCcw,
  Crop,
  ClipboardPaste
} from 'lucide-react';
import { PaletteColor } from '../../types/pyxel';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { TraceOverlayConfig } from './PixelCanvas';

type ImportColorMode = 'auto16' | 'auto32' | 'fullrgb' | 'current';
type SamplingMode = 'crisp' | 'smooth';

interface ImageImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSize: number;
  currentFrameIdx: number;
  palette: PaletteColor[];
  initialFile?: File | null;
  onConsumedInitialFile?: () => void;
  onImportPixels: (
    grid: number[][],
    targetSize: 8 | 16 | 32 | 64,
    applyAllFrames: boolean,
    fileName: string,
    alsoTrace?: TraceOverlayConfig | null,
    extractedPalette?: PaletteColor[] | null
  ) => void;
  onSetTraceOnly: (trace: TraceOverlayConfig, targetSize: 8 | 16 | 32 | 64) => void;
}

function makeClipboardFileName(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `clipboard_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return 0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db;
}

function findClosestPaletteIndex(
  r: number,
  g: number,
  b: number,
  palette: PaletteColor[],
  protectBlackOutline: boolean
): number {
  const startIdx = protectBlackOutline && palette.length > 1 ? 1 : 0;
  let bestIdx = startIdx;
  let bestDist = Infinity;

  for (let i = startIdx; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i].rgb;
    const dist = colorDistance(r, g, b, pr, pg, pb);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function drawCroppedToCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dstSize: number,
  fitMode: 'cover' | 'contain',
  cropZoom: number,
  cropOffsetX: number,
  cropOffsetY: number,
  smooth: boolean
) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const baseSize = fitMode === 'cover' ? Math.min(iw, ih) : Math.max(iw, ih);
  const cropDim = baseSize / cropZoom;
  const sx = (iw - cropDim) / 2 - cropOffsetX * baseSize;
  const sy = (ih - cropDim) / 2 - cropOffsetY * baseSize;
  const scale = dstSize / cropDim;
  const dx = -sx * scale;
  const dy = -sy * scale;

  ctx.imageSmoothingEnabled = smooth;
  if (smooth) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(img, dx, dy, iw * scale, ih * scale);
}

/**
 * Extract optimal K colors using Farthest-Point Initialization + K-Means
 */
function extractOptimalPalette(
  bufR: Float32Array,
  bufG: Float32Array,
  bufB: Float32Array,
  isTransparent: Uint8Array,
  maxColors: number
): PaletteColor[] {
  const samples: [number, number, number][] = [];
  const seen = new Set<number>();

  for (let i = 0; i < bufR.length; i++) {
    if (isTransparent[i]) continue;
    const r = Math.round(bufR[i]);
    const g = Math.round(bufG[i]);
    const b = Math.round(bufB[i]);
    samples.push([r, g, b]);
    seen.add((r << 16) | (g << 8) | b);
  }

  const baseTransparent: PaletteColor = { index: 0, hex: '#000000', name: 'Transparent', rgb: [0, 0, 0] };
  if (samples.length === 0) return [baseTransparent];

  if (seen.size <= maxColors) {
    const uniq: [number, number, number][] = [];
    seen.forEach((key) => {
      uniq.push([(key >> 16) & 255, (key >> 8) & 255, key & 255]);
    });
    uniq.sort((a, b) => (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) - (0.299 * b[0] + 0.587 * b[1] + 0.114 * b[2]));
    return [
      baseTransparent,
      ...uniq.map((rgb, i) => ({
        index: i + 1,
        hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
        name: rgbToHex(rgb[0], rgb[1], rgb[2]),
        rgb,
      })),
    ];
  }

  const centroids: [number, number, number][] = [];
  let darkestIdx = 0;
  let minLuma = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const luma = 0.299 * samples[i][0] + 0.587 * samples[i][1] + 0.114 * samples[i][2];
    if (luma < minLuma) {
      minLuma = luma;
      darkestIdx = i;
    }
  }
  centroids.push([...samples[darkestIdx]]);

  const minDistSq = new Float32Array(samples.length);
  minDistSq.fill(Infinity);

  while (centroids.length < maxColors) {
    const last = centroids[centroids.length - 1];
    let farthestIdx = 0;
    let maxDist = -1;
    for (let i = 0; i < samples.length; i++) {
      const d = colorDistance(samples[i][0], samples[i][1], samples[i][2], last[0], last[1], last[2]);
      if (d < minDistSq[i]) minDistSq[i] = d;
      if (minDistSq[i] > maxDist) {
        maxDist = minDistSq[i];
        farthestIdx = i;
      }
    }
    if (maxDist <= 0) break;
    centroids.push([...samples[farthestIdx]]);
  }

  const k = centroids.length;
  for (let iter = 0; iter < 10; iter++) {
    const sumR = new Float64Array(k);
    const sumG = new Float64Array(k);
    const sumB = new Float64Array(k);
    const counts = new Int32Array(k);

    for (let i = 0; i < samples.length; i++) {
      const [sr, sg, sb] = samples[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = colorDistance(sr, sg, sb, centroids[c][0], centroids[c][1], centroids[c][2]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      sumR[bestC] += sr;
      sumG[bestC] += sg;
      sumB[bestC] += sb;
      counts[bestC]++;
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = [
          Math.round(sumR[c] / counts[c]),
          Math.round(sumG[c] / counts[c]),
          Math.round(sumB[c] / counts[c]),
        ];
      }
    }
  }

  centroids.sort(
    (a, b) =>
      (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) -
      (0.299 * b[0] + 0.587 * b[1] + 0.114 * b[2])
  );

  return [
    baseTransparent,
    ...centroids.map((rgb, i) => ({
      index: i + 1,
      hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
      name: rgbToHex(rgb[0], rgb[1], rgb[2]),
      rgb,
    })),
  ];
}

export const ImageImportModal: React.FC<ImageImportModalProps> = ({
  isOpen,
  onClose,
  currentSize,
  currentFrameIdx,
  palette = PYXEL_PALETTE,
  initialFile = null,
  onConsumedInitialFile,
  onImportPixels,
  onSetTraceOnly,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('imported_image');
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [clipboardError, setClipboardError] = useState<string | null>(null);

  // Interactive Crop State
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [cropZoom, setCropZoom] = useState<number>(1.0);
  const [cropOffsetX, setCropOffsetX] = useState<number>(0);
  const [cropOffsetY, setCropOffsetY] = useState<number>(0);
  const [isDraggingCrop, setIsDraggingCrop] = useState<boolean>(false);
  const cropDragStartRef = useRef<{ x: number; y: number; offX: number; offY: number }>({
    x: 0,
    y: 0,
    offX: 0,
    offY: 0,
  });
  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Conversion Options
  const [targetSize, setTargetSize] = useState<8 | 16 | 32 | 64>(
    ([8, 16, 32, 64].includes(currentSize) ? currentSize : 64) as 8 | 16 | 32 | 64
  );
  const [colorMode, setColorMode] = useState<ImportColorMode>('auto16');
  const [samplingMode, setSamplingMode] = useState<SamplingMode>('crisp');
  const [dithering, setDithering] = useState<boolean>(false);
  const [protectBlack, setProtectBlack] = useState<boolean>(true);
  const [removeBg, setRemoveBg] = useState<boolean>(true);
  const [removeFringe, setRemoveFringe] = useState<boolean>(false);
  const [bgTolerance, setBgTolerance] = useState<number>(36);
  const [wandPoints, setWandPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [brightness, setBrightness] = useState<number>(0);
  const [contrast, setContrast] = useState<number>(0);
  const [applyAllFrames, setApplyAllFrames] = useState<boolean>(false);

  const [previewGrid, setPreviewGrid] = useState<number[][] | null>(null);
  const [previewPalette, setPreviewPalette] = useState<PaletteColor[]>(palette);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetCrop = useCallback(() => {
    setCropZoom(1.0);
    setCropOffsetX(0);
    setCropOffsetY(0);
  }, []);

  useEffect(() => {
    if (isOpen && [8, 16, 32, 64].includes(currentSize)) {
      setTargetSize(currentSize as 8 | 16 | 32 | 64);
    }
  }, [isOpen, currentSize]);

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('PNG / JPG / WebP などの画像ファイルを選択してください。');
      return;
    }
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'imported_sprite';
    setFileName(baseName);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        setImageUrl(dataUrl);
        setLoadedImg(img);
        setCropZoom(1.0);
        setCropOffsetX(0);
        setCropOffsetY(0);
        setWandPoints([]);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }, []);

  // Load initial file passed via global Ctrl+V paste or drag-and-drop
  useEffect(() => {
    if (isOpen && initialFile) {
      loadFile(initialFile);
      onConsumedInitialFile?.();
    }
  }, [isOpen, initialFile, loadFile, onConsumedInitialFile]);

  // Support Ctrl+V paste while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            setClipboardError(null);
            loadFile(new File([blob], makeClipboardFileName(), { type: blob.type }));
          }
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, loadFile]);

  const handlePasteFromClipboardButton = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setClipboardError(null);
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      setClipboardError('このブラウザではボタン読取に非対応です。そのまま Ctrl+V を押して貼り付けてください。');
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          loadFile(new File([blob], makeClipboardFileName(), { type: imgType }));
          return;
        }
      }
      setClipboardError('クリップボードに画像が見つかりませんでした（画像をコピーまたは Win+Shift+S でスクショ後に実行してください）。');
    } catch {
      setClipboardError('クリップボードの読取許可が得られませんでした。代わりに Ctrl+V を押して貼り付けてください。');
    }
  };

  // Native wheel zoom inside crop box
  useEffect(() => {
    const box = cropBoxRef.current;
    if (!box || !loadedImg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setCropZoom((z) => Math.max(0.5, Math.min(4.0, Number((z + delta).toFixed(2)))));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [loadedImg]);

  // Draw interactive crop preview canvas (left box)
  useEffect(() => {
    const canvas = cropCanvasRef.current;
    if (!canvas || !loadedImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dim = 224;
    canvas.width = dim;
    canvas.height = dim;

    // Checkerboard background for out-of-bounds area
    const check = 8;
    for (let y = 0; y < dim; y += check) {
      for (let x = 0; x < dim; x += check) {
        ctx.fillStyle = ((x / check + y / check) % 2 === 0) ? '#0f172a' : '#1e293b';
        ctx.fillRect(x, y, check, check);
      }
    }

    drawCroppedToCanvas(ctx, loadedImg, dim, fitMode, cropZoom, cropOffsetX, cropOffsetY, true);

    // Subtle Rule-of-Thirds crop guide overlay
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dim / 3, 0);
    ctx.lineTo(dim / 3, dim);
    ctx.moveTo((dim * 2) / 3, 0);
    ctx.lineTo((dim * 2) / 3, dim);
    ctx.moveTo(0, dim / 3);
    ctx.lineTo(dim, dim / 3);
    ctx.moveTo(0, (dim * 2) / 3);
    ctx.lineTo(dim, (dim * 2) / 3);
    ctx.stroke();
  }, [loadedImg, fitMode, cropZoom, cropOffsetX, cropOffsetY]);

  // Run real-time pixelization whenever image, crop, or options change
  useEffect(() => {
    if (!loadedImg) {
      setPreviewGrid(null);
      return;
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = targetSize;
    offscreen.height = targetSize;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.clearRect(0, 0, targetSize, targetSize);
    drawCroppedToCanvas(
      ctx,
      loadedImg,
      targetSize,
      fitMode,
      cropZoom,
      cropOffsetX,
      cropOffsetY,
      samplingMode === 'smooth'
    );

    const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
    const data = imgData.data;

    const total = targetSize * targetSize;
    const bufR = new Float32Array(total);
    const bufG = new Float32Array(total);
    const bufB = new Float32Array(total);
    const isTransparent = new Uint8Array(total);

    const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
    const clampByte = (v: number) => Math.max(0, Math.min(255, v));

    for (let i = 0; i < total; i++) {
      const a = data[i * 4 + 3];
      if (a < 100) {
        isTransparent[i] = 1;
        continue;
      }
      bufR[i] = clampByte(contrastFactor * (data[i * 4] - 128) + 128 + brightness);
      bufG[i] = clampByte(contrastFactor * (data[i * 4 + 1] - 128) + 128 + brightness);
      bufB[i] = clampByte(contrastFactor * (data[i * 4 + 2] - 128) + 128 + brightness);
    }

    // Shared BFS flood-fill helper for 4-corner auto-bg and user-clicked Magic Wand pockets
    const tolSq = bgTolerance * bgTolerance;
    const bgRefColors: Array<[number, number, number]> = [];

    const floodFillTransparent = (startIdx: number) => {
      if (startIdx < 0 || startIdx >= total || isTransparent[startIdx]) return;
      const refR = bufR[startIdx];
      const refG = bufG[startIdx];
      const refB = bufB[startIdx];
      bgRefColors.push([refR, refG, refB]);

      const visited = new Uint8Array(total);
      const queue: number[] = [startIdx];
      visited[startIdx] = 1;

      while (queue.length > 0) {
        const idx = queue.shift()!;
        const dist = colorDistance(bufR[idx], bufG[idx], bufB[idx], refR, refG, refB);
        if (dist <= tolSq) {
          isTransparent[idx] = 1;
          const y = Math.floor(idx / targetSize);
          const x = idx % targetSize;
          const neighbors = [
            [x + 1, y],
            [x - 1, y],
            [x, y + 1],
            [x, y - 1],
          ];
          for (const [nx, ny] of neighbors) {
            if (nx >= 0 && nx < targetSize && ny >= 0 && ny < targetSize) {
              const nIdx = ny * targetSize + nx;
              if (!visited[nIdx] && !isTransparent[nIdx]) {
                visited[nIdx] = 1;
                queue.push(nIdx);
              }
            }
          }
        }
      }
    };

    // Optional flood-fill background removal starting from 4 corners
    if (removeBg) {
      const corners = [
        0,
        targetSize - 1,
        (targetSize - 1) * targetSize,
        targetSize * targetSize - 1,
      ];
      for (const startIdx of corners) {
        floodFillTransparent(startIdx);
      }
    }

    // User-clicked Magic Wand transparent pockets (hair gaps, under arms, enclosed spaces)
    for (const pt of wandPoints) {
      if (pt.x >= 0 && pt.x < targetSize && pt.y >= 0 && pt.y < targetSize) {
        floodFillTransparent(pt.y * targetSize + pt.x);
      }
    }

    // Optional 1-pass Edge Fringe Removal (trims blended anti-alias halo next to removed background)
    if (removeFringe && bgRefColors.length > 0) {
      const fringeTolSq = (bgTolerance * 1.65 + 14) ** 2;
      const toTrim: number[] = [];
      for (let y = 0; y < targetSize; y++) {
        for (let x = 0; x < targetSize; x++) {
          const idx = y * targetSize + x;
          if (isTransparent[idx]) continue;
          const hasTransparentNeighbor =
            (x > 0 && isTransparent[idx - 1]) ||
            (x < targetSize - 1 && isTransparent[idx + 1]) ||
            (y > 0 && isTransparent[idx - targetSize]) ||
            (y < targetSize - 1 && isTransparent[idx + targetSize]);
          if (!hasTransparentNeighbor) continue;

          // Protect dark line-art outlines from being eroded
          const luma = 0.299 * bufR[idx] + 0.587 * bufG[idx] + 0.114 * bufB[idx];
          if (luma < 55) continue;

          for (const [br, bg, bb] of bgRefColors) {
            if (colorDistance(bufR[idx], bufG[idx], bufB[idx], br, bg, bb) <= fringeTolSq) {
              toTrim.push(idx);
              break;
            }
          }
        }
      }
      for (const idx of toTrim) {
        isTransparent[idx] = 1;
      }
    }

    const grid: number[][] = Array(targetSize)
      .fill(0)
      .map(() => Array(targetSize).fill(0));

    if (colorMode === 'fullrgb') {
      const dynamicPalette: PaletteColor[] = [
        { index: 0, hex: '#000000', name: 'Transparent', rgb: [0, 0, 0] },
      ];
      const colorMap = new Map<string, number>();

      for (let y = 0; y < targetSize; y++) {
        for (let x = 0; x < targetSize; x++) {
          const idx = y * targetSize + x;
          if (isTransparent[idx]) {
            grid[y][x] = 0;
            continue;
          }
          const r = Math.round(clampByte(bufR[idx]));
          const g = Math.round(clampByte(bufG[idx]));
          const b = Math.round(clampByte(bufB[idx]));
          const hex = rgbToHex(r, g, b);
          let palIdx = colorMap.get(hex);
          if (palIdx === undefined) {
            palIdx = dynamicPalette.length;
            colorMap.set(hex, palIdx);
            dynamicPalette.push({ index: palIdx, hex, name: hex, rgb: [r, g, b] });
          }
          grid[y][x] = palIdx;
        }
      }

      setPreviewPalette(dynamicPalette);
      setPreviewGrid(grid);
      return;
    }

    let activePalette = palette;
    if (colorMode === 'auto16') {
      activePalette = extractOptimalPalette(bufR, bufG, bufB, isTransparent, 15);
    } else if (colorMode === 'auto32') {
      activePalette = extractOptimalPalette(bufR, bufG, bufB, isTransparent, 31);
    }

    const useProtectBlack = colorMode === 'current' ? protectBlack : true;

    for (let y = 0; y < targetSize; y++) {
      for (let x = 0; x < targetSize; x++) {
        const idx = y * targetSize + x;
        if (isTransparent[idx]) {
          grid[y][x] = 0;
          continue;
        }

        const oldR = clampByte(bufR[idx]);
        const oldG = clampByte(bufG[idx]);
        const oldB = clampByte(bufB[idx]);

        const palIdx = findClosestPaletteIndex(oldR, oldG, oldB, activePalette, useProtectBlack);
        grid[y][x] = palIdx;

        if (dithering) {
          const [newR, newG, newB] = activePalette[palIdx].rgb;
          const errR = oldR - newR;
          const errG = oldG - newG;
          const errB = oldB - newB;

          const distribute = (nx: number, ny: number, weight: number) => {
            if (nx >= 0 && nx < targetSize && ny >= 0 && ny < targetSize) {
              const nIdx = ny * targetSize + nx;
              if (!isTransparent[nIdx]) {
                bufR[nIdx] += errR * weight;
                bufG[nIdx] += errG * weight;
                bufB[nIdx] += errB * weight;
              }
            }
          };

          distribute(x + 1, y, 7 / 16);
          distribute(x - 1, y + 1, 3 / 16);
          distribute(x, y + 1, 5 / 16);
          distribute(x + 1, y + 1, 1 / 16);
        }
      }
    }

    setPreviewPalette(activePalette);
    setPreviewGrid(grid);
  }, [
    loadedImg,
    targetSize,
    colorMode,
    samplingMode,
    fitMode,
    cropZoom,
    cropOffsetX,
    cropOffsetY,
    dithering,
    protectBlack,
    removeBg,
    removeFringe,
    bgTolerance,
    wandPoints,
    brightness,
    contrast,
    palette,
  ]);

  // Draw pixelized preview canvas (right box)
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !previewGrid) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewDim = 224;
    canvas.width = previewDim;
    canvas.height = previewDim;
    const cell = previewDim / targetSize;

    const check = Math.max(4, cell / 2);
    for (let y = 0; y < previewDim; y += check) {
      for (let x = 0; x < previewDim; x += check) {
        ctx.fillStyle = ((Math.floor(x / check) + Math.floor(y / check)) % 2 === 0) ? '#0f172a' : '#1e293b';
        ctx.fillRect(x, y, check, check);
      }
    }

    for (let r = 0; r < targetSize; r++) {
      for (let c = 0; c < targetSize; c++) {
        const colorIdx = previewGrid[r]?.[c] ?? 0;
        if (colorIdx !== 0) {
          ctx.fillStyle = previewPalette[colorIdx]?.hex || '#ffffff';
          ctx.fillRect(c * cell, r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }, [previewGrid, targetSize, previewPalette]);

  // Crop drag handlers
  const handleCropMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingCrop(true);
    cropDragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      offX: cropOffsetX,
      offY: cropOffsetY,
    };
  };

  const handleCropMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingCrop || !cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    const dx = e.clientX - cropDragStartRef.current.x;
    const dy = e.clientY - cropDragStartRef.current.y;
    const nextX = cropDragStartRef.current.offX + (dx / rect.width) / cropZoom;
    const nextY = cropDragStartRef.current.offY + (dy / rect.height) / cropZoom;
    setCropOffsetX(Math.max(-1.5, Math.min(1.5, nextX)));
    setCropOffsetY(Math.max(-1.5, Math.min(1.5, nextY)));
  };

  const handleCropMouseUp = () => {
    setIsDraggingCrop(false);
  };

  // Click on right pixelated preview to flood-fill transparent pocket (Magic Wand)
  const handlePreviewClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !previewGrid) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * targetSize);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * targetSize);
    if (x < 0 || x >= targetSize || y < 0 || y >= targetSize) return;
    if (previewGrid[y]?.[x] === 0) return;
    setWandPoints((prev) => [...prev, { x, y }]);
  };

  if (!isOpen) return null;

  const makeTraceConfig = (): TraceOverlayConfig | null => {
    if (!imageUrl) return null;
    return {
      url: imageUrl,
      opacity: 0.45,
      visible: true,
      fitMode,
      abovePixels: false,
      cropZoom,
      cropOffsetX,
      cropOffsetY,
    };
  };

  const paletteToExport = colorMode === 'current' ? null : previewPalette;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">画像読み込み ＆ クロップ・ドット絵変換スタジオ</h2>
              <p className="text-[11px] text-slate-400">
                ドラッグ＆ホイールで自在に切り抜き・最適16/32色抽出・フルRGB対応（Ctrl+V貼り付け可）
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Dropzone / File Selector */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition-all ${
              isDraggingFile
                ? 'border-cyan-400 bg-cyan-500/10'
                : imageUrl
                ? 'border-slate-700 hover:border-cyan-500/60 bg-slate-950/60'
                : 'border-slate-700 hover:border-cyan-400 bg-slate-950/80 py-10'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadFile(file);
              }}
            />
            <div className="flex flex-col items-center gap-2">
              <Upload className={`w-5 h-5 ${isDraggingFile ? 'text-cyan-300' : 'text-slate-400'}`} />
              <p className="text-xs font-medium text-slate-200">
                {imageUrl
                  ? `選択中: ${fileName}（クリック / ドロップ / Ctrl+V で別の画像に変更）`
                  : 'ここに画像をドラッグ＆ドロップ、クリックして選択、または Ctrl+V で貼り付け'}
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handlePasteFromClipboardButton}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 hover:text-white text-xs font-semibold transition-all"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-cyan-400" />
                  <span>クリップボードから貼り付け (Ctrl+V)</span>
                </button>
              </div>
              {clipboardError && (
                <p className="text-[11px] text-amber-300">{clipboardError}</p>
              )}
              {!imageUrl && (
                <p className="text-[11px] text-slate-500">
                  Win+Shift+S のスクショやブラウザ「画像をコピー」をそのまま Ctrl+V で即ドット化できます
                </p>
              )}
            </div>
          </div>

          {imageUrl && previewGrid && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Left: Interactive Cropper + Pixelized Preview */}
              <div className="md:col-span-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {/* Interactive Crop Box */}
                  <div className="bg-slate-950 border border-amber-500/40 rounded-xl p-2.5 flex flex-col items-center">
                    <span className="text-[10px] font-mono text-amber-300 mb-1.5 flex items-center gap-1">
                      <Crop className="w-3 h-3" />
                      切り抜き (ドラッグ＆ホイール)
                    </span>
                    <div
                      ref={cropBoxRef}
                      onMouseDown={handleCropMouseDown}
                      onMouseMove={handleCropMouseMove}
                      onMouseUp={handleCropMouseUp}
                      onMouseLeave={handleCropMouseUp}
                      className={`relative w-full aspect-square bg-slate-900 rounded-lg overflow-hidden border-2 border-amber-400/50 select-none ${
                        isDraggingCrop ? 'cursor-grabbing' : 'cursor-grab'
                      }`}
                    >
                      <canvas
                        ref={cropCanvasRef}
                        className="w-full h-full block pointer-events-none"
                      />
                      <div className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-slate-950/80 rounded text-[9px] font-mono text-amber-300 pointer-events-none flex items-center gap-0.5">
                        <Move className="w-2.5 h-2.5" />
                        {Math.round(cropZoom * 100)}%
                      </div>
                    </div>
                  </div>

                  {/* Pixelized Result (Click for Magic Wand Transparency) */}
                  <div className="bg-slate-950 border border-cyan-500/40 rounded-xl p-2.5 flex flex-col items-center">
                    <span className="text-[10px] font-mono text-cyan-300 mb-1.5 flex items-center gap-1">
                      <Wand2 className="w-3 h-3 text-fuchsia-400" />
                      結果 ({targetSize}×{targetSize}) · クリック透過
                    </span>
                    <div className="relative w-full aspect-square bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center border border-slate-800">
                      <canvas
                        ref={previewCanvasRef}
                        onClick={handlePreviewClick}
                        title="クリックした場所と隣接する同系色を透過抜きします（髪の隙間・腕の間など）"
                        className="pixelated w-full h-full object-contain cursor-crosshair"
                      />
                    </div>
                    <div className="w-full flex items-center justify-between mt-1.5 text-[10px]">
                      <span className="text-slate-400 font-mono">
                        🪄 透過点: <strong className="text-fuchsia-300">{wandPoints.length}</strong>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={wandPoints.length === 0}
                          onClick={() => setWandPoints((prev) => prev.slice(0, -1))}
                          className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-35"
                          title="直前のクリック透過を1手戻す"
                        >
                          戻す
                        </button>
                        <button
                          type="button"
                          disabled={wandPoints.length === 0}
                          onClick={() => setWandPoints([])}
                          className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-rose-300 disabled:opacity-35"
                          title="クリック透過をすべてリセット"
                        >
                          リセット
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Crop Zoom Slider & Fit Controls */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1">
                      <Crop className="w-3.5 h-3.5" />
                      クロップ調整
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setFitMode('cover');
                          resetCrop();
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] border transition-all ${
                          fitMode === 'cover'
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-200 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        正方形クロップ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFitMode('contain');
                          resetCrop();
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] border transition-all ${
                          fitMode === 'contain'
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-200 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        全体フィット
                      </button>
                      <button
                        type="button"
                        onClick={resetCrop}
                        className="p-1 text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded transition-colors"
                        title="位置・ズームを中央リセット"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400 w-10">ズーム</span>
                    <input
                      type="range"
                      min={0.5}
                      max={4.0}
                      step={0.05}
                      value={cropZoom}
                      onChange={(e) => setCropZoom(Number(e.target.value))}
                      className="flex-1 accent-amber-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                    />
                    <span className="text-[10px] font-mono text-amber-300 w-10 text-right">
                      {Math.round(cropZoom * 100)}%
                    </span>
                  </div>
                </div>

                {/* Extracted Palette Preview */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1.5">
                    <span>使用パレット</span>
                    <span className="text-cyan-300">
                      {colorMode === 'fullrgb'
                        ? `フルRGB (${previewPalette.length - 1}色)`
                        : `${previewPalette.length - 1}色 + 透過`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {previewPalette.slice(1, 33).map((c) => (
                      <div
                        key={c.index}
                        className="w-4 h-4 rounded-sm border border-slate-700/80"
                        style={{ backgroundColor: c.hex }}
                        title={c.hex}
                      />
                    ))}
                    {previewPalette.length > 33 && (
                      <span className="text-[10px] font-mono text-slate-400 ml-1">
                        +{previewPalette.length - 33}色
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Tuning Controls */}
              <div className="md:col-span-6 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  <span>カラー＆変換パラメータ</span>
                </div>

                {/* Color Mode Selector */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">カラーパレット方式</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'auto16', label: '✨ 最適16色 (GBA/SFC級)' },
                      { id: 'auto32', label: '💎 最適32色 (リッチ)' },
                      { id: 'fullrgb', label: '🌈 フルRGB (原色無制限)' },
                      { id: 'current', label: '👾 現在の固定パレット' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setColorMode(m.id as ImportColorMode)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border text-left transition-all ${
                          colorMode === m.id
                            ? 'bg-gradient-to-r from-cyan-500/25 to-purple-500/25 border-cyan-400 text-white shadow-sm'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Downsampling Mode (Crisp vs Smooth) */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">ドット縮小方式</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSamplingMode('crisp')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                        samplingMode === 'crisp'
                          ? 'bg-rose-500/20 border-rose-500/60 text-rose-200 font-semibold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                      title="ボカシ無しで縮小。アニメ絵や線画の輪郭が灰色ににじまずパキッと出ます"
                    >
                      🔪 くっきり (アニメ・線画向け)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSamplingMode('smooth')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                        samplingMode === 'smooth'
                          ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-200 font-semibold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                      title="滑らかに補間して縮小。写真や3D・リアル画のグラデーション向け"
                    >
                      📷 なめらか (写真・3D向け)
                    </button>
                  </div>
                </div>

                {/* Target Size */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">出力サイズ</label>
                  <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                    {([8, 16, 32, 64] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                        setTargetSize(s);
                        setWandPoints([]);
                      }}
                        className={`py-1 rounded text-[11px] font-mono transition-all ${
                          targetSize === s
                            ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {s}x{s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Checkboxes */}
                <div className="space-y-1.5 pt-0.5">
                  {colorMode !== 'fullrgb' && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dithering}
                        onChange={(e) => setDithering(e.target.checked)}
                        className="accent-cyan-500 rounded"
                      />
                      <span>ディザリング (Floyd-Steinberg 網掛け階調)</span>
                    </label>
                  )}
                  {colorMode === 'current' && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={protectBlack}
                        onChange={(e) => setProtectBlack(e.target.checked)}
                        className="accent-cyan-500 rounded"
                      />
                      <span>黒い輪郭を透過抜けさせない (色1に保護)</span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeBg}
                      onChange={(e) => setRemoveBg(e.target.checked)}
                      className="accent-cyan-500 rounded"
                    />
                    <span>四隅の背景色を自動で透過抜きする</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeFringe}
                      onChange={(e) => setRemoveFringe(e.target.checked)}
                      className="accent-fuchsia-500 rounded"
                    />
                    <span>縁フリンジ自動除去（透過境界のにじみを削る）</span>
                  </label>
                </div>

                {(removeBg || wandPoints.length > 0 || removeFringe) && (
                  <div className="pl-5 space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                      <span>背景抜きの許容幅</span>
                      <span>{bgTolerance}</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={bgTolerance}
                      onChange={(e) => setBgTolerance(Number(e.target.value))}
                      className="w-full accent-cyan-400 h-1 bg-slate-800 rounded-lg cursor-pointer"
                    />
                  </div>
                )}

                {/* Brightness & Contrast */}
                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono mb-0.5">
                      <span>明るさ</span>
                      <span>{brightness > 0 ? `+${brightness}` : brightness}</span>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={60}
                      step={5}
                      value={brightness}
                      onChange={(e) => setBrightness(Number(e.target.value))}
                      className="w-full accent-rose-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono mb-0.5">
                      <span>コントラスト</span>
                      <span>{contrast > 0 ? `+${contrast}` : contrast}</span>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={60}
                      step={5}
                      value={contrast}
                      onChange={(e) => setContrast(Number(e.target.value))}
                      className="w-full accent-amber-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>

                {/* Frame Target */}
                <div className="pt-1 border-t border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400">取り込み先:</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setApplyAllFrames(false)}
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        !applyAllFrames
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      現在のF{currentFrameIdx + 1}のみ
                    </button>
                    <button
                      type="button"
                      onClick={() => setApplyAllFrames(true)}
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        applyAllFrames
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      全4フレーム
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between flex-wrap gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            キャンセル
          </button>

          {imageUrl && previewGrid && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const trace = makeTraceConfig();
                  if (trace) {
                    onSetTraceOnly(trace, targetSize);
                    onClose();
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-semibold transition-all"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>下絵として敷く</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportPixels(previewGrid, targetSize, applyAllFrames, fileName, makeTraceConfig(), paletteToExport);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-200 border border-cyan-500/50 rounded-lg text-xs font-semibold transition-all"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>変換＋下絵も敷く</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportPixels(previewGrid, targetSize, applyAllFrames, fileName, null, paletteToExport);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white rounded-lg text-xs font-bold shadow-lg shadow-rose-500/20 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>ドット絵として取り込む</span>
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
