import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Paintbrush,
  Eraser,
  PaintBucket,
  Pipette,
  Undo2,
  Redo2,
  Columns,
  Grid,
  Trash2,
  Copy,
  FilePlus2,
  Replace
} from 'lucide-react';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { PaletteColor } from '../../types/pyxel';

type Tool = 'pencil' | 'eraser' | 'bucket' | 'replace' | 'dropper';

interface PixelCanvasProps {
  size: number; // 8, 16, 32, or 64
  frames: number[][][]; // [frameIdx][row][col]
  currentFrameIdx: number;
  selectedColorIndex: number;
  palette?: PaletteColor[];
  onUpdateFrame: (frameIdx: number, newGrid: number[][]) => void;
  onSelectColor: (index: number) => void;
  onChangeFrameIdx: (idx: number) => void;
  onClearFrame: (frameIdx: number) => void;
  onDuplicateFrame: (fromIdx: number, toIdx: number) => void;
  onSaveToLibrary?: () => void;
  onResizeCanvas?: (newSize: 8 | 16 | 32 | 64) => void;
  onNewBlankCanvas?: () => void;
}

export const PixelCanvas: React.FC<PixelCanvasProps> = ({
  size,
  frames,
  currentFrameIdx,
  selectedColorIndex,
  palette = PYXEL_PALETTE,
  onUpdateFrame,
  onSelectColor,
  onChangeFrameIdx,
  onClearFrame,
  onDuplicateFrame,
  onSaveToLibrary,
  onResizeCanvas,
  onNewBlankCanvas,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<Tool>('pencil');
  const [symmetry, setSymmetry] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<boolean>(false);

  // Undo / Redo history for current frame
  const [history, setHistory] = useState<number[][][]>([]);
  const [historyStep, setHistoryStep] = useState<number>(-1);

  const currentGrid = frames[currentFrameIdx] || Array(size).fill(0).map(() => Array(size).fill(0));

  // Initialize history when currentFrame changes externally
  useEffect(() => {
    setHistory([JSON.parse(JSON.stringify(currentGrid))]);
    setHistoryStep(0);
  }, [currentFrameIdx]);

  const pushHistory = (newGrid: number[][]) => {
    const updatedHistory = history.slice(0, historyStep + 1);
    updatedHistory.push(JSON.parse(JSON.stringify(newGrid)));
    if (updatedHistory.length > 30) updatedHistory.shift();
    setHistory(updatedHistory);
    setHistoryStep(updatedHistory.length - 1);
  };

  const undo = () => {
    if (historyStep > 0) {
      const prevGrid = JSON.parse(JSON.stringify(history[historyStep - 1]));
      setHistoryStep(historyStep - 1);
      onUpdateFrame(currentFrameIdx, prevGrid);
    }
  };

  const redo = () => {
    if (historyStep < history.length - 1) {
      const nextGrid = JSON.parse(JSON.stringify(history[historyStep + 1]));
      setHistoryStep(historyStep + 1);
      onUpdateFrame(currentFrameIdx, nextGrid);
    }
  };

  // Canvas drawing effect
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const cellWidth = canvasWidth / size;
    const cellHeight = canvasHeight / size;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    // Render checkered background for transparency (color 0)
    const checkSize = cellWidth / 2;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const colorIdx = currentGrid[r]?.[c] ?? 0;
        if (colorIdx === 0) {
          // Checker pattern
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(c * cellWidth, r * cellHeight, cellWidth, cellHeight);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(c * cellWidth, r * cellHeight, checkSize, checkSize);
          ctx.fillRect(c * cellWidth + checkSize, r * cellHeight + checkSize, checkSize, checkSize);
        } else {
          ctx.fillStyle = palette[colorIdx]?.hex || '#ffffff';
          ctx.fillRect(c * cellWidth, r * cellHeight, cellWidth, cellHeight);
        }
      }
    }

    // Symmetry centerline
    if (symmetry) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(canvasWidth / 2, 0);
      ctx.lineTo(canvasWidth / 2, canvasHeight);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Grid lines
    if (showGrid) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= size; i++) {
        ctx.moveTo(i * cellWidth, 0);
        ctx.lineTo(i * cellWidth, canvasHeight);
        ctx.moveTo(0, i * cellHeight);
        ctx.lineTo(canvasWidth, i * cellHeight);
      }
      ctx.stroke();
    }
  }, [currentGrid, size, symmetry, showGrid, palette]);

  // Handle cell click / drag
  const applyToolToCell = useCallback((r: number, c: number) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;

    if (tool === 'dropper') {
      const color = currentGrid[r][c];
      onSelectColor(color);
      setTool('pencil');
      return;
    }

    const newGrid = currentGrid.map(row => [...row]);
    const targetColor = tool === 'eraser' ? 0 : selectedColorIndex;

    if (tool === 'replace') {
      const origColor = currentGrid[r][c];
      if (origColor === targetColor) return;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (newGrid[y][x] === origColor) {
            newGrid[y][x] = targetColor;
          }
        }
      }
      pushHistory(newGrid);
      onUpdateFrame(currentFrameIdx, newGrid);
      return;
    }

    if (tool === 'bucket') {
      const origColor = currentGrid[r][c];
      if (origColor === targetColor) return;

      const queue: [number, number][] = [[r, c]];
      const visited = new Set<string>();

      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        const key = `${cr},${cc}`;
        if (visited.has(key)) continue;
        visited.add(key);

        if (cr < 0 || cr >= size || cc < 0 || cc >= size) continue;
        if (newGrid[cr][cc] !== origColor) continue;

        newGrid[cr][cc] = targetColor;

        queue.push([cr + 1, cc], [cr - 1, cc], [cr, cc + 1], [cr, cc - 1]);
      }

      pushHistory(newGrid);
      onUpdateFrame(currentFrameIdx, newGrid);
      return;
    }

    // Pencil or Eraser
    let changed = false;
    if (newGrid[r][c] !== targetColor) {
      newGrid[r][c] = targetColor;
      changed = true;
    }

    if (symmetry) {
      const mirrorC = size - 1 - c;
      if (newGrid[r][mirrorC] !== targetColor) {
        newGrid[r][mirrorC] = targetColor;
        changed = true;
      }
    }

    if (changed) {
      onUpdateFrame(currentFrameIdx, newGrid);
    }
  }, [tool, size, currentGrid, selectedColorIndex, symmetry, currentFrameIdx, onSelectColor, onUpdateFrame]);

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const col = Math.floor((x / rect.width) * size);
    const row = Math.floor((y / rect.height) * size);
    return { row, col };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const coords = getCanvasCoords(e);
    if (coords) applyToolToCell(coords.row, coords.col);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || tool === 'bucket' || tool === 'replace' || tool === 'dropper') return;
    const coords = getCanvasCoords(e);
    if (coords) applyToolToCell(coords.row, coords.col);
  };

  const handleMouseUp = () => {
    if (isDrawing) {
      setIsDrawing(false);
      pushHistory(currentGrid);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col items-center">
      {/* Top Toolbar */}
      <div className="w-full flex items-center justify-between mb-4 flex-wrap gap-2">
        {/* Drawing Tools */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => setTool('pencil')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'pencil' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="Pencil Tool"
          >
            <Paintbrush className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('eraser')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'eraser' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="Eraser (Color 0)"
          >
            <Eraser className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('bucket')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'bucket' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="Fill Bucket (つなぎ塗りつぶし)"
          >
            <PaintBucket className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('replace')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'replace' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="Color Replace (画面内の同色を一括置換)"
          >
            <Replace className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('dropper')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'dropper' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="Eyedropper Color Picker (スポイト)"
          >
            <Pipette className="w-4 h-4" />
          </button>
        </div>

        {/* Symmetry & Grid Toggles */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => setSymmetry(!symmetry)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
              symmetry ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'text-slate-400 hover:text-white'
            }`}
            title="Mirror Symmetry (Left/Right)"
          >
            <Columns className="w-3.5 h-3.5" />
            <span>Symmetry</span>
          </button>
          <button
            onClick={() => setShowGrid(!showGrid)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
              showGrid ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-white'
            }`}
            title="Toggle Pixel Grid"
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={undo}
            disabled={historyStep <= 0}
            className="p-1.5 rounded-md text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:text-slate-400"
            title="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={redo}
            disabled={historyStep >= history.length - 1}
            className="p-1.5 rounded-md text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:text-slate-400"
            title="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Size Switcher */}
        {onResizeCanvas && (
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            {([8, 16, 32, 64] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onResizeCanvas(s)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all ${
                  size === s
                    ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={`Switch canvas to ${s}x${s}`}
              >
                {s}x{s}
              </button>
            ))}
          </div>
        )}

        {/* New Blank Canvas Button */}
        {onNewBlankCanvas && (
          <button
            type="button"
            onClick={onNewBlankCanvas}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-white rounded-lg text-xs font-semibold border border-rose-500/30 transition-all shadow-sm"
            title="キャンバスを全消去して白紙から自分で描く"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-rose-400" />
            <span>白紙から描く</span>
          </button>
        )}
      </div>

      {/* Main Canvas */}
      <div className="relative border-4 border-slate-800 rounded-xl overflow-hidden shadow-2xl bg-slate-950 group">
        <canvas
          ref={canvasRef}
          width={384}
          height={384}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="pixelated cursor-crosshair block"
        />
      </div>

      {/* Frame Switcher Bar */}
      <div className="w-full mt-4 flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 flex-wrap gap-2">
        <div className="flex items-center space-x-1.5">
          <span className="text-xs font-mono text-slate-400 mr-1">Frames:</span>
          {frames.map((_, idx) => (
            <button
              key={idx}
              onClick={() => onChangeFrameIdx(idx)}
              className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-all ${
                currentFrameIdx === idx
                  ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                  : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              F{idx + 1}
            </button>
          ))}
        </div>

        {/* Frame Actions */}
        <div className="flex items-center space-x-2">
          {onSaveToLibrary && (
            <button
              onClick={() => {
                onSaveToLibrary();
                setSaveToast(true);
                setTimeout(() => setSaveToast(false), 2000);
              }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border transition-all ${
                saveToast
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                  : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
              }`}
              title="保管庫に保存する"
            >
              <span>{saveToast ? '✓ 保管しました！' : '⭐ 保管庫に保存'}</span>
            </button>
          )}
          <button
            onClick={() => {
              const nextIdx = (currentFrameIdx + 1) % frames.length;
              onDuplicateFrame(currentFrameIdx, nextIdx);
            }}
            className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-md text-xs border border-slate-800 transition-all"
            title="Duplicate to Next Frame"
          >
            <Copy className="w-3.5 h-3.5 text-amber-400" />
            <span>Clone to F{((currentFrameIdx + 1) % frames.length) + 1}</span>
          </button>
          <button
            onClick={() => onClearFrame(currentFrameIdx)}
            className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 rounded-md text-xs border border-slate-800 hover:border-rose-800 transition-all"
            title="Clear Current Frame"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>
    </div>
  );
};
