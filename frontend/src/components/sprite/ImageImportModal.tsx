import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  Image as ImageIcon,
  Sparkles,
  Layers,
  Sliders,
  Check,
  Wand2
} from 'lucide-react';
import { PaletteColor } from '../../types/pyxel';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { TraceOverlayConfig } from './PixelCanvas';

interface ImageImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSize: number;
  currentFrameIdx: number;
  palette: PaletteColor[];
  onImportPixels: (
    grid: number[][],
    targetSize: 8 | 16 | 32 | 64,
    applyAllFrames: boolean,
    fileName: string,
    alsoTrace?: TraceOverlayConfig | null
  ) => void;
  onSetTraceOnly: (trace: TraceOverlayConfig, targetSize: 8 | 16 | 32 | 64) => void;
}

// Perceptual color distance (RGB weighted)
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
  let bestIdx = protectBlackOutline ? 1 : 0;
  let bestDist = Infinity;
  const startIdx = protectBlackOutline ? 1 : 0;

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

export const ImageImportModal: React.FC<ImageImportModalProps> = ({
  isOpen,
  onClose,
  currentSize,
  currentFrameIdx,
  palette = PYXEL_PALETTE,
  onImportPixels,
  onSetTraceOnly,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('imported_image');
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Conversion Options
  const [targetSize, setTargetSize] = useState<8 | 16 | 32 | 64>(
    ([8, 16, 32, 64].includes(currentSize) ? currentSize : 32) as 8 | 16 | 32 | 64
  );
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [dithering, setDithering] = useState<boolean>(false);
  const [protectBlack, setProtectBlack] = useState<boolean>(true);
  const [removeBg, setRemoveBg] = useState<boolean>(false);
  const [bgTolerance, setBgTolerance] = useState<number>(36);
  const [brightness, setBrightness] = useState<number>(0); // -60 to +60
  const [contrast, setContrast] = useState<number>(0); // -60 to +60
  const [applyAllFrames, setApplyAllFrames] = useState<boolean>(false);

  const [previewGrid, setPreviewGrid] = useState<number[][] | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync default target size when modal opens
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
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }, []);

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
            loadFile(new File([blob], 'pasted_image.png', { type: blob.type }));
          }
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, loadFile]);

  // Run real-time pixelization whenever image or options change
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
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const iw = loadedImg.naturalWidth;
    const ih = loadedImg.naturalHeight;

    if (fitMode === 'cover') {
      const minDim = Math.min(iw, ih);
      const sx = (iw - minDim) / 2;
      const sy = (ih - minDim) / 2;
      ctx.drawImage(loadedImg, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);
    } else {
      const scale = Math.min(targetSize / iw, targetSize / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (targetSize - dw) / 2;
      const dy = (targetSize - dh) / 2;
      ctx.drawImage(loadedImg, 0, 0, iw, ih, dx, dy, dw, dh);
    }

    const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
    const data = imgData.data;

    // Prepare float RGB buffer + alpha mask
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
      const r = clampByte(contrastFactor * (data[i * 4] - 128) + 128 + brightness);
      const g = clampByte(contrastFactor * (data[i * 4 + 1] - 128) + 128 + brightness);
      const b = clampByte(contrastFactor * (data[i * 4 + 2] - 128) + 128 + brightness);
      bufR[i] = r;
      bufG[i] = g;
      bufB[i] = b;
    }

    // Optional flood-fill background removal starting from 4 corners
    if (removeBg) {
      const corners = [
        0,
        targetSize - 1,
        (targetSize - 1) * targetSize,
        targetSize * targetSize - 1,
      ];
      const visited = new Uint8Array(total);
      const tolSq = bgTolerance * bgTolerance;

      for (const startIdx of corners) {
        if (visited[startIdx] || isTransparent[startIdx]) continue;
        const refR = bufR[startIdx];
        const refG = bufG[startIdx];
        const refB = bufB[startIdx];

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
      }
    }

    // Quantize to active 16-color palette (with optional Floyd-Steinberg dithering)
    const grid: number[][] = Array(targetSize)
      .fill(0)
      .map(() => Array(targetSize).fill(0));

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

        const palIdx = findClosestPaletteIndex(oldR, oldG, oldB, palette, protectBlack);
        grid[y][x] = palIdx;

        if (dithering) {
          const [newR, newG, newB] = palette[palIdx].rgb;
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

    setPreviewGrid(grid);
  }, [loadedImg, targetSize, fitMode, dithering, protectBlack, removeBg, bgTolerance, brightness, contrast, palette]);

  // Draw pixelized preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !previewGrid) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewDim = 224;
    canvas.width = previewDim;
    canvas.height = previewDim;
    const cell = previewDim / targetSize;

    // Checkerboard background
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
          ctx.fillStyle = palette[colorIdx]?.hex || '#ffffff';
          ctx.fillRect(c * cell, r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }, [previewGrid, targetSize, palette]);

  if (!isOpen) return null;

  const makeTraceConfig = (): TraceOverlayConfig | null => {
    if (!imageUrl) return null;
    return {
      url: imageUrl,
      opacity: 0.45,
      visible: true,
      fitMode,
      abovePixels: false,
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">画像読み込み ＆ ドット絵変換スタジオ</h2>
              <p className="text-[11px] text-slate-400">
                ローカル画像やクリップボード（Ctrl+V）から自動ドット変換、または下絵トレースとして読み込み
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
        <div className="p-5 space-y-5">
          {/* Dropzone / File Selector */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
              isDragging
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
              <Upload className={`w-6 h-6 ${isDragging ? 'text-cyan-300' : 'text-slate-400'}`} />
              <p className="text-xs font-medium text-slate-200">
                {imageUrl
                  ? `選択中: ${fileName}（クリックまたはドロップで別の画像に変更）`
                  : 'ここに画像をドラッグ＆ドロップ、クリックして選択、または Ctrl+V で貼り付け'}
              </p>
              {!imageUrl && (
                <p className="text-[11px] text-slate-500">PNG / JPG / WebP 対応・サーバー送信なし（即時オフライン変換）</p>
              )}
            </div>
          </div>

          {imageUrl && previewGrid && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Left: Visual Comparison Preview */}
              <div className="md:col-span-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {/* Original */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex flex-col items-center">
                    <span className="text-[10px] font-mono text-slate-400 mb-2">元画像 (Original)</span>
                    <div className="w-full aspect-square bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center border border-slate-800">
                      <img
                        src={imageUrl}
                        alt="Original"
                        className={`w-full h-full ${fitMode === 'cover' ? 'object-cover' : 'object-contain'}`}
                      />
                    </div>
                  </div>

                  {/* Pixelized Result */}
                  <div className="bg-slate-950 border border-cyan-500/40 rounded-xl p-2.5 flex flex-col items-center">
                    <span className="text-[10px] font-mono text-cyan-300 mb-2">
                      変換結果 ({targetSize}×{targetSize})
                    </span>
                    <div className="w-full aspect-square bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center border border-slate-800">
                      <canvas
                        ref={previewCanvasRef}
                        className="pixelated w-full h-full object-contain"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Tips */}
                <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-lg text-[11px] text-slate-400 leading-relaxed">
                  💡 <strong className="text-slate-200">おすすめの使い方：</strong>
                  「変換＋下絵」で取り込んでから、キャンバスの<strong className="text-cyan-300">ホイール拡大＆Space移動</strong>で目や輪郭を数ドット手直しするとプロ級の仕上がりになります！
                </div>
              </div>

              {/* Right: Tuning Controls */}
              <div className="md:col-span-6 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 mb-1">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  <span>変換パラメータ調整</span>
                </div>

                {/* Target Size */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">出力サイズ</label>
                  <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                    {([8, 16, 32, 64] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setTargetSize(s)}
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

                {/* Fit Mode */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFitMode('cover')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                      fitMode === 'cover'
                        ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    正方形クロップ (Cover)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('contain')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                      fitMode === 'contain'
                        ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    全体フィット (Contain)
                  </button>
                </div>

                {/* Checkboxes */}
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dithering}
                      onChange={(e) => setDithering(e.target.checked)}
                      className="accent-cyan-500 rounded"
                    />
                    <span>ディザリング (Floyd-Steinberg 網掛け階調)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={protectBlack}
                      onChange={(e) => setProtectBlack(e.target.checked)}
                      className="accent-cyan-500 rounded"
                    />
                    <span>黒い輪郭を透過抜けさせない (色1に保護)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeBg}
                      onChange={(e) => setRemoveBg(e.target.checked)}
                      className="accent-cyan-500 rounded"
                    />
                    <span>四隅の背景色を自動で透過抜きする</span>
                  </label>
                </div>

                {removeBg && (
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
                <div className="grid grid-cols-2 gap-3 pt-1">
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
                title="ドット変換せず、半透明の下絵としてキャンバスに敷いて自分でドットを打つ"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>下絵として敷く（トレース用）</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportPixels(previewGrid, targetSize, applyAllFrames, fileName, makeTraceConfig());
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-200 border border-cyan-500/50 rounded-lg text-xs font-semibold transition-all"
                title="自動変換結果を取り込みつつ、元画像も下絵に敷いて細かい修正をしやすくする"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>変換＋下絵も敷く</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportPixels(previewGrid, targetSize, applyAllFrames, fileName, null);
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
