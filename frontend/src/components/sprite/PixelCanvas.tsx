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
  Replace,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Hand,
  ImagePlus,
  Eye,
  EyeOff,
  X,
  Layers,
  BoxSelect,
  FlipHorizontal2,
  FlipVertical2,
  ClipboardPaste,
  Check
} from 'lucide-react';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { PaletteColor } from '../../types/pyxel';
import { EffectivePreviewItem } from '../../hooks/useMlStudio';
import {
  SelectionRect,
  extractRectFromGrid,
  clearRectInGrid,
  fillRectInGrid,
  compositeFloatingOntoGrid,
  flipGrid,
  rotateGrid90,
  rotatePixelsRotSprite,
  cloneGrid
} from '../../utils/gridOps';

type Tool = 'pencil' | 'eraser' | 'bucket' | 'replace' | 'dropper' | 'select' | 'pan';

interface FloatingSelection {
  x: number;
  y: number;
  w: number;
  h: number;
  pixels: number[][];
  sourcePixels: number[][];
  angleDeg: number;
  baseGrid: number[][];
  originalGrid: number[][];
}

export interface TraceOverlayConfig {
  url: string;
  opacity: number;
  visible: boolean;
  fitMode: 'cover' | 'contain';
  abovePixels: boolean;
  cropZoom?: number;
  cropOffsetX?: number;
  cropOffsetY?: number;
}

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
  onSaveToLibrary?: () => void | Promise<void>;
  isSavedInLibrary?: boolean;
  onResizeCanvas?: (newSize: 8 | 16 | 32 | 64) => void;
  onNewBlankCanvas?: () => void;
  onOpenImageImport?: () => void;
  traceOverlay?: TraceOverlayConfig | null;
  onUpdateTraceOverlay?: (overlay: TraceOverlayConfig | null) => void;
  previewItems?: EffectivePreviewItem[] | null;
  isPolishPreviewActive?: boolean;
  onCyclePreviewPixel?: (x: number, y: number) => void;
}

const VIEWPORT_SIZE = 384;
const INTERNAL_CANVAS_SIZE = 512; // Cleanly divisible by 8, 16, 32, 64
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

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
  isSavedInLibrary = false,
  onResizeCanvas,
  onNewBlankCanvas,
  onOpenImageImport,
  traceOverlay,
  onUpdateTraceOverlay,
  previewItems,
  isPolishPreviewActive = false,
  onCyclePreviewPixel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const traceImgRef = useRef<HTMLImageElement | null>(null);
  const [traceImgLoaded, setTraceImgLoaded] = useState<number>(0);

  const [tool, setTool] = useState<Tool>('pencil');
  const [symmetry, setSymmetry] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<'new' | 'overwrite' | null>(null);
  const [hoverCell, setHoverCell] = useState<{ row: number; col: number } | null>(null);

  // Floating Rectangular Selection & Clipboard State
  const [selectionRect, setSelectionRect] = useState<SelectionRect | null>(null);
  const [floating, setFloating] = useState<FloatingSelection | null>(null);
  const [clipboard, setClipboard] = useState<{ w: number; h: number; pixels: number[][] } | null>(null);
  const [isSelectingRect, setIsSelectingRect] = useState<boolean>(false);
  const [isDraggingFloat, setIsDraggingFloat] = useState<boolean>(false);
  const selectAnchorRef = useRef<{ row: number; col: number }>({ row: 0, col: 0 });
  const floatDragStartRef = useRef<{ row: number; col: number; origX: number; origY: number }>({
    row: 0,
    col: 0,
    origX: 0,
    origY: 0,
  });

  // Zoom & Pan State
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number }>({
    clientX: 0,
    clientY: 0,
    panX: 0,
    panY: 0,
  });

  // Keep latest zoom/pan in ref for native wheel listener
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  useEffect(() => {
    zoomRef.current = zoom;
    panRef.current = pan;
  }, [zoom, pan]);

  // Undo / Redo history for current frame
  const [history, setHistory] = useState<number[][][]>([]);
  const [historyStep, setHistoryStep] = useState<number>(-1);

  const currentGrid = frames[currentFrameIdx] || Array(size).fill(0).map(() => Array(size).fill(0));

  // Clamp pan so canvas remains accessible within viewport
  const clampPan = useCallback((x: number, y: number, z: number) => {
    if (z <= 1) return { x: 0, y: 0 };
    const maxOffset = VIEWPORT_SIZE * (z - 1);
    const margin = 48; // Slight breathing room
    return {
      x: Math.min(margin, Math.max(-maxOffset - margin, x)),
      y: Math.min(margin, Math.max(-maxOffset - margin, y)),
    };
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const zoomAtPoint = useCallback(
    (newZoomRaw: number, focalX: number, focalY: number) => {
      const oldZoom = zoomRef.current;
      const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(newZoomRaw.toFixed(2))));
      if (newZoom === oldZoom) return;

      if (newZoom <= 1) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const oldPan = panRef.current;
      const worldX = (focalX - oldPan.x) / oldZoom;
      const worldY = (focalY - oldPan.y) / oldZoom;
      const nextPanX = focalX - worldX * newZoom;
      const nextPanY = focalY - worldY * newZoom;

      setZoom(newZoom);
      setPan(clampPan(nextPanX, nextPanY, newZoom));
    },
    [clampPan]
  );

  const handleZoomStep = (direction: 'in' | 'out') => {
    const steps = [1, 1.5, 2, 3, 4, 6, 8];
    const current = zoomRef.current;
    let next = current;
    if (direction === 'in') {
      next = steps.find((s) => s > current + 0.05) ?? MAX_ZOOM;
    } else {
      next = [...steps].reverse().find((s) => s < current - 0.05) ?? MIN_ZOOM;
    }
    zoomAtPoint(next, VIEWPORT_SIZE / 2, VIEWPORT_SIZE / 2);
  };

  // Load trace overlay image element when URL changes
  useEffect(() => {
    if (!traceOverlay?.url) {
      traceImgRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      traceImgRef.current = img;
      setTraceImgLoaded((v) => v + 1);
    };
    img.src = traceOverlay.url;
  }, [traceOverlay?.url]);

  // Initialize history when currentFrame or size changes externally
  const isInternalHistoryOpRef = useRef<boolean>(false);
  useEffect(() => {
    setHistory([JSON.parse(JSON.stringify(currentGrid))]);
    setHistoryStep(0);
    setSelectionRect(null);
    setFloating(null);
  }, [currentFrameIdx, size]);

  const pushHistory = useCallback((newGrid: number[][]) => {
    setHistory((prev) => {
      const updated = prev.slice(0, historyStep + 1);
      updated.push(JSON.parse(JSON.stringify(newGrid)));
      if (updated.length > 40) updated.shift();
      setHistoryStep(updated.length - 1);
      return updated;
    });
  }, [historyStep]);

  // Capture external mutations (e.g. Auto-Polish, Shift, Flip, Auto-Outline) into Undo stack
  useEffect(() => {
    if (isDrawing) return;
    if (isInternalHistoryOpRef.current) {
      isInternalHistoryOpRef.current = false;
      return;
    }
    const top = history[historyStep];
    if (!top || top.length !== currentGrid.length) return;
    if (JSON.stringify(top) !== JSON.stringify(currentGrid)) {
      pushHistory(currentGrid);
    }
  }, [currentGrid, isDrawing, history, historyStep, pushHistory]);

  const undo = useCallback(() => {
    if (historyStep > 0) {
      isInternalHistoryOpRef.current = true;
      const prevGrid = JSON.parse(JSON.stringify(history[historyStep - 1]));
      setHistoryStep(historyStep - 1);
      onUpdateFrame(currentFrameIdx, prevGrid);
    }
  }, [history, historyStep, currentFrameIdx, onUpdateFrame]);

  const redo = useCallback(() => {
    if (historyStep < history.length - 1) {
      isInternalHistoryOpRef.current = true;
      const nextGrid = JSON.parse(JSON.stringify(history[historyStep + 1]));
      setHistoryStep(historyStep + 1);
      onUpdateFrame(currentFrameIdx, nextGrid);
    }
  }, [history, historyStep, currentFrameIdx, onUpdateFrame]);

  // --- Floating Selection Operations ---
  const commitFloating = useCallback(() => {
    if (!floating) return;
    const merged = compositeFloatingOntoGrid(floating.baseGrid, floating.pixels, floating.x, floating.y);
    pushHistory(merged);
    onUpdateFrame(currentFrameIdx, merged);
    setFloating(null);
    setSelectionRect(null);
  }, [floating, pushHistory, onUpdateFrame, currentFrameIdx]);

  const cancelSelection = useCallback(() => {
    setFloating(null);
    setSelectionRect(null);
    setIsSelectingRect(false);
    setIsDraggingFloat(false);
  }, []);

  const handleSelectToolChange = useCallback(
    (nextTool: Tool) => {
      if (floating && nextTool !== 'select' && nextTool !== 'pan') {
        commitFloating();
      }
      setTool(nextTool);
    },
    [floating, commitFloating]
  );

  const handleCopySelection = useCallback(() => {
    if (floating) {
      setClipboard({
        w: floating.w,
        h: floating.h,
        pixels: cloneGrid(floating.pixels),
      });
      return true;
    }
    if (selectionRect) {
      const pixels = extractRectFromGrid(currentGrid, selectionRect);
      setClipboard({
        w: selectionRect.w,
        h: selectionRect.h,
        pixels,
      });
      return true;
    }
    return false;
  }, [floating, selectionRect, currentGrid]);

  const handlePasteSelection = useCallback(() => {
    if (!clipboard) return false;
    let base = currentGrid;
    if (floating) {
      base = compositeFloatingOntoGrid(floating.baseGrid, floating.pixels, floating.x, floating.y);
      pushHistory(base);
      onUpdateFrame(currentFrameIdx, base);
    }
    const startX = selectionRect
      ? Math.min(size - 1, selectionRect.x)
      : Math.max(0, Math.floor((size - clipboard.w) / 2));
    const startY = selectionRect
      ? Math.min(size - 1, selectionRect.y)
      : Math.max(0, Math.floor((size - clipboard.h) / 2));

    setFloating({
      x: startX,
      y: startY,
      w: clipboard.w,
      h: clipboard.h,
      pixels: cloneGrid(clipboard.pixels),
      sourcePixels: cloneGrid(clipboard.pixels),
      angleDeg: 0,
      baseGrid: cloneGrid(base),
      originalGrid: cloneGrid(base),
    });
    setSelectionRect(null);
    setTool('select');
    return true;
  }, [clipboard, floating, selectionRect, currentGrid, size, pushHistory, onUpdateFrame, currentFrameIdx]);

  const handleDeleteSelection = useCallback(() => {
    if (floating) {
      const next = cloneGrid(floating.baseGrid);
      pushHistory(next);
      onUpdateFrame(currentFrameIdx, next);
      setFloating(null);
      setSelectionRect(null);
      return;
    }
    if (selectionRect) {
      const next = clearRectInGrid(currentGrid, selectionRect);
      pushHistory(next);
      onUpdateFrame(currentFrameIdx, next);
      setSelectionRect(null);
    }
  }, [floating, selectionRect, currentGrid, pushHistory, onUpdateFrame, currentFrameIdx]);

  const handleFlipSelection = useCallback(
    (axis: 'h' | 'v') => {
      if (floating) {
        const flipped = flipGrid(floating.pixels, axis);
        setFloating({
          ...floating,
          pixels: flipped,
          sourcePixels: cloneGrid(flipped),
          angleDeg: 0,
        });
        return;
      }
      if (selectionRect) {
        const pixels = flipGrid(extractRectFromGrid(currentGrid, selectionRect), axis);
        const baseGrid = clearRectInGrid(currentGrid, selectionRect);
        setFloating({
          x: selectionRect.x,
          y: selectionRect.y,
          w: selectionRect.w,
          h: selectionRect.h,
          pixels,
          sourcePixels: cloneGrid(pixels),
          angleDeg: 0,
          baseGrid,
          originalGrid: cloneGrid(currentGrid),
        });
        setSelectionRect(null);
      }
    },
    [floating, selectionRect, currentGrid]
  );

  const handleRotateSelection90 = useCallback(
    (dir: 'cw' | 'ccw') => {
      if (floating) {
        const rotated = rotateGrid90(floating.pixels, dir);
        const newH = rotated.length;
        const newW = newH > 0 ? rotated[0].length : 0;
        const cx = floating.x + floating.w / 2;
        const cy = floating.y + floating.h / 2;
        setFloating({
          ...floating,
          x: Math.round(cx - newW / 2),
          y: Math.round(cy - newH / 2),
          w: newW,
          h: newH,
          pixels: rotated,
          sourcePixels: cloneGrid(rotated),
          angleDeg: 0,
        });
        return;
      }
      if (selectionRect) {
        const extracted = extractRectFromGrid(currentGrid, selectionRect);
        const rotated = rotateGrid90(extracted, dir);
        const newH = rotated.length;
        const newW = newH > 0 ? rotated[0].length : 0;
        const cx = selectionRect.x + selectionRect.w / 2;
        const cy = selectionRect.y + selectionRect.h / 2;
        const baseGrid = clearRectInGrid(currentGrid, selectionRect);
        setFloating({
          x: Math.round(cx - newW / 2),
          y: Math.round(cy - newH / 2),
          w: newW,
          h: newH,
          pixels: rotated,
          sourcePixels: cloneGrid(rotated),
          angleDeg: 0,
          baseGrid,
          originalGrid: cloneGrid(currentGrid),
        });
        setSelectionRect(null);
      }
    },
    [floating, selectionRect, currentGrid]
  );

  const handleRotateSelectionAngle = useCallback(
    (nextAngle: number) => {
      const clamped = Math.max(-180, Math.min(180, Math.round(nextAngle)));
      if (floating) {
        const rotated = rotatePixelsRotSprite(floating.sourcePixels, clamped);
        const newH = rotated.length;
        const newW = newH > 0 ? rotated[0].length : 0;
        const cx = floating.x + floating.w / 2;
        const cy = floating.y + floating.h / 2;
        setFloating({
          ...floating,
          x: Math.round(cx - newW / 2),
          y: Math.round(cy - newH / 2),
          w: newW,
          h: newH,
          pixels: rotated,
          angleDeg: clamped,
        });
        return;
      }
      if (selectionRect) {
        const extracted = extractRectFromGrid(currentGrid, selectionRect);
        const rotated = rotatePixelsRotSprite(extracted, clamped);
        const newH = rotated.length;
        const newW = newH > 0 ? rotated[0].length : 0;
        const cx = selectionRect.x + selectionRect.w / 2;
        const cy = selectionRect.y + selectionRect.h / 2;
        const baseGrid = clearRectInGrid(currentGrid, selectionRect);
        setFloating({
          x: Math.round(cx - newW / 2),
          y: Math.round(cy - newH / 2),
          w: newW,
          h: newH,
          pixels: rotated,
          sourcePixels: cloneGrid(extracted),
          angleDeg: clamped,
          baseGrid,
          originalGrid: cloneGrid(currentGrid),
        });
        setSelectionRect(null);
      }
    },
    [floating, selectionRect, currentGrid]
  );

  const handleFillSelection = useCallback(() => {
    if (floating) {
      const filled = floating.pixels.map((row) => row.map(() => selectedColorIndex));
      setFloating({
        ...floating,
        pixels: filled,
        sourcePixels: cloneGrid(filled),
        angleDeg: 0,
      });
      return;
    }
    if (selectionRect) {
      const next = fillRectInGrid(currentGrid, selectionRect, selectedColorIndex);
      pushHistory(next);
      onUpdateFrame(currentFrameIdx, next);
    }
  }, [floating, selectionRect, selectedColorIndex, currentGrid, pushHistory, onUpdateFrame, currentFrameIdx]);

  // Keyboard shortcuts: Space for pan, Ctrl+Z/Y for Undo/Redo, Ctrl+C/V, Enter, Esc, Delete for Selection
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement;
      return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.getAttribute('contenteditable') === 'true');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isInputFocused()) return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setIsSpacePressed(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (floating) {
          cancelSelection();
          return;
        }
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (floating || selectionRect) {
          e.preventDefault();
          handleCopySelection();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboard) {
          e.preventDefault();
          handlePasteSelection();
        }
      } else if (e.key === 'Enter' && floating) {
        e.preventDefault();
        commitFloating();
      } else if (e.key === 'Escape' && (floating || selectionRect)) {
        e.preventDefault();
        cancelSelection();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (floating || selectionRect)) {
        e.preventDefault();
        handleDeleteSelection();
      } else if (floating && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        setFloating((prev) => (prev ? { ...prev, x: prev.x + dx, y: prev.y + dy } : null));
      } else if (e.key === '0' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        resetView();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        setIsPanning(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    undo,
    redo,
    resetView,
    floating,
    selectionRect,
    clipboard,
    commitFloating,
    cancelSelection,
    handleCopySelection,
    handlePasteSelection,
    handleDeleteSelection,
  ]);

  // Native wheel event listener for cursor-centered zoom without scrolling page
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const focalX = e.clientX - rect.left;
      const focalY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      zoomAtPoint(zoomRef.current * factor, focalX, focalY);
    };

    vp.addEventListener('wheel', handleWheel, { passive: false });
    return () => vp.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint]);

  // Helper to draw trace image onto canvas
  const drawTraceImage = useCallback(
    (ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number) => {
      if (!traceOverlay?.visible || !traceImgRef.current) return;
      const img = traceImgRef.current;
      if (!img.naturalWidth || !img.naturalHeight) return;

      ctx.save();
      ctx.globalAlpha = traceOverlay.opacity;

      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const cropZoom = traceOverlay.cropZoom ?? 1;
      const cropOffsetX = traceOverlay.cropOffsetX ?? 0;
      const cropOffsetY = traceOverlay.cropOffsetY ?? 0;

      const baseSize = traceOverlay.fitMode === 'cover' ? Math.min(iw, ih) : Math.max(iw, ih);
      const cropDim = baseSize / cropZoom;
      const sx = (iw - cropDim) / 2 - cropOffsetX * baseSize;
      const sy = (ih - cropDim) / 2 - cropOffsetY * baseSize;
      const scale = canvasWidth / cropDim;
      const dx = -sx * scale;
      const dy = -sy * scale;
      ctx.drawImage(img, dx, dy, iw * scale, ih * scale);
      ctx.restore();
    },
    [traceOverlay]
  );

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

    // 1. Render checkered background for transparency (color 0)
    const checkSize = cellWidth / 2;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(c * cellWidth, r * cellHeight, cellWidth, cellHeight);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(c * cellWidth, r * cellHeight, checkSize, checkSize);
        ctx.fillRect(c * cellWidth + checkSize, r * cellHeight + checkSize, checkSize, checkSize);
      }
    }

    // 2. Trace overlay UNDER pixels
    if (traceOverlay && !traceOverlay.abovePixels) {
      drawTraceImage(ctx, canvasWidth, canvasHeight);
    }

    // 3. Render actual pixel colors (compositing floating selection live if active)
    const renderGrid = floating
      ? compositeFloatingOntoGrid(floating.baseGrid, floating.pixels, floating.x, floating.y)
      : currentGrid;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const colorIdx = renderGrid[r]?.[c] ?? 0;
        if (colorIdx !== 0) {
          ctx.fillStyle = palette[colorIdx]?.hex || '#ffffff';
          ctx.fillRect(c * cellWidth, r * cellHeight, cellWidth, cellHeight);
        }
      }
    }

    // 4. Trace overlay ABOVE pixels (semi-transparent guide)
    if (traceOverlay && traceOverlay.abovePixels) {
      drawTraceImage(ctx, canvasWidth, canvasHeight);
    }

    // 5. Grid lines
    if (showGrid) {
      ctx.strokeStyle = zoom >= 3 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = Math.max(0.5, 1 / zoom);
      ctx.beginPath();
      for (let i = 0; i <= size; i++) {
        ctx.moveTo(i * cellWidth, 0);
        ctx.lineTo(i * cellWidth, canvasHeight);
        ctx.moveTo(0, i * cellHeight);
        ctx.lineTo(canvasWidth, i * cellHeight);
      }
      ctx.stroke();
    }

    // 6. Symmetry centerline
    if (symmetry) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.lineWidth = Math.max(1, 2 / zoom);
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(canvasWidth / 2, 0);
      ctx.lineTo(canvasWidth / 2, canvasHeight);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 6.5 Unified Active Learning Preview Overlay (snap / erase / outline / reject)
    if (isPolishPreviewActive && previewItems && previewItems.length > 0) {
      const lw = Math.max(1.5, 2.5 / zoom);
      for (const item of previewItems) {
        const px = item.x * cellWidth;
        const py = item.y * cellHeight;

        ctx.save();
        if (item.action === 'reject') {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.9)';
          ctx.lineWidth = lw * 0.85;
          ctx.setLineDash([3 / zoom, 3 / zoom]);
          ctx.strokeRect(px + 1, py + 1, cellWidth - 2, cellHeight - 2);
        } else if (item.action === 'erase') {
          ctx.fillStyle = item.isManual ? 'rgba(217, 70, 239, 0.35)' : 'rgba(244, 63, 94, 0.32)';
          ctx.fillRect(px, py, cellWidth, cellHeight);
          ctx.strokeStyle = item.isManual ? '#e879f9' : '#fb7185';
          ctx.lineWidth = lw;
          ctx.strokeRect(px + 0.5, py + 0.5, cellWidth - 1, cellHeight - 1);
          ctx.beginPath();
          ctx.moveTo(px + cellWidth * 0.24, py + cellHeight * 0.24);
          ctx.lineTo(px + cellWidth * 0.76, py + cellHeight * 0.76);
          ctx.moveTo(px + cellWidth * 0.76, py + cellHeight * 0.24);
          ctx.lineTo(px + cellWidth * 0.24, py + cellHeight * 0.76);
          ctx.stroke();
        } else if (item.action === 'snap') {
          const targetHex = palette[item.to_color]?.hex || '#facc15';
          ctx.fillStyle = targetHex;
          ctx.globalAlpha = 0.65;
          ctx.fillRect(px + cellWidth * 0.15, py + cellHeight * 0.15, cellWidth * 0.7, cellHeight * 0.7);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = lw;
          ctx.strokeRect(px + 0.5, py + 0.5, cellWidth - 1, cellHeight - 1);
        } else if (item.action === 'outline') {
          const targetHex = palette[item.to_color]?.hex || '#22d3ee';
          ctx.fillStyle = targetHex;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(px, py, cellWidth, cellHeight);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = lw;
          ctx.strokeRect(px + 0.5, py + 0.5, cellWidth - 1, cellHeight - 1);
        }
        ctx.restore();
      }
    }

    // 6.8 Selection / Floating Selection Outline
    const activeBox = floating
      ? { x: floating.x, y: floating.y, w: floating.w, h: floating.h, isFloating: true }
      : selectionRect
      ? { ...selectionRect, isFloating: false }
      : null;

    if (activeBox) {
      const bx = activeBox.x * cellWidth;
      const by = activeBox.y * cellHeight;
      const bw = activeBox.w * cellWidth;
      const bh = activeBox.h * cellHeight;
      ctx.save();
      if (!activeBox.isFloating) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.10)';
        ctx.fillRect(bx, by, bw, bh);
      }
      ctx.strokeStyle = activeBox.isFloating ? '#facc15' : '#22d3ee';
      ctx.lineWidth = Math.max(1.5, 2.5 / zoom);
      ctx.setLineDash([5 / zoom, 3 / zoom]);
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      ctx.restore();
    }

    // 7. Hover cell highlight cursor
    if (hoverCell && tool !== 'pan' && !isSpacePressed && !isPanning) {
      const { row, col } = hoverCell;
      if (row >= 0 && row < size && col >= 0 && col < size) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = Math.max(1, 2 / zoom);
        ctx.strokeRect(col * cellWidth + 0.5, row * cellHeight + 0.5, cellWidth - 1, cellHeight - 1);

        if (symmetry && (tool === 'pencil' || tool === 'eraser')) {
          const mirrorC = size - 1 - col;
          if (mirrorC !== col) {
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
            ctx.strokeRect(mirrorC * cellWidth + 0.5, row * cellHeight + 0.5, cellWidth - 1, cellHeight - 1);
          }
        }
      }
    }
  }, [currentGrid, size, symmetry, showGrid, palette, zoom, hoverCell, tool, isSpacePressed, isPanning, traceOverlay, traceImgLoaded, drawTraceImage, previewItems, isPolishPreviewActive, selectionRect, floating]);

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
  }, [tool, size, currentGrid, selectedColorIndex, symmetry, currentFrameIdx, onSelectColor, onUpdateFrame, pushHistory]);

  const getCanvasCoords = (e: React.MouseEvent<HTMLDivElement | HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const col = Math.floor((x / rect.width) * size);
    const row = Math.floor((y / rect.height) * size);
    if (col < 0 || col >= size || row < 0 || row >= size) return null;
    return { row, col };
  };

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Middle click, Space + Left click, or Pan tool => Pan mode
    if (e.button === 1 || tool === 'pan' || isSpacePressed) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      return;
    }

    if (e.button !== 0) return;

    const coords = getCanvasCoords(e);
    // In Active Learning Preview Mode, clicking any pixel cycles: 補正(SNAP) -> 削除(ERASE) -> 却下(KEEP)
    if (isPolishPreviewActive && coords && onCyclePreviewPixel) {
      onCyclePreviewPixel(coords.col, coords.row);
      return;
    }

    // Rectangular Floating Selection Tool
    if (tool === 'select') {
      if (!coords) {
        if (floating) commitFloating();
        else setSelectionRect(null);
        return;
      }

      // If floating selection is active: drag if inside, commit if outside
      if (floating) {
        const insideFloat =
          coords.col >= floating.x &&
          coords.col < floating.x + floating.w &&
          coords.row >= floating.y &&
          coords.row < floating.y + floating.h;
        if (insideFloat) {
          setIsDraggingFloat(true);
          floatDragStartRef.current = {
            row: coords.row,
            col: coords.col,
            origX: floating.x,
            origY: floating.y,
          };
          return;
        } else {
          commitFloating();
          // Start a fresh selection drag from clicked point
          selectAnchorRef.current = coords;
          setIsSelectingRect(true);
          setSelectionRect({ x: coords.col, y: coords.row, w: 1, h: 1 });
          return;
        }
      }

      // If static selectionRect exists and user clicks inside it -> lift into floating and start dragging
      if (selectionRect) {
        const insideRect =
          coords.col >= selectionRect.x &&
          coords.col < selectionRect.x + selectionRect.w &&
          coords.row >= selectionRect.y &&
          coords.row < selectionRect.y + selectionRect.h;
        if (insideRect) {
          const pixels = extractRectFromGrid(currentGrid, selectionRect);
          const baseGrid = clearRectInGrid(currentGrid, selectionRect);
          setFloating({
            x: selectionRect.x,
            y: selectionRect.y,
            w: selectionRect.w,
            h: selectionRect.h,
            pixels,
            sourcePixels: cloneGrid(pixels),
            angleDeg: 0,
            baseGrid,
            originalGrid: cloneGrid(currentGrid),
          });
          setSelectionRect(null);
          setIsDraggingFloat(true);
          floatDragStartRef.current = {
            row: coords.row,
            col: coords.col,
            origX: selectionRect.x,
            origY: selectionRect.y,
          };
          return;
        }
      }

      // Otherwise start new marquee selection
      selectAnchorRef.current = coords;
      setIsSelectingRect(true);
      setSelectionRect({ x: coords.col, y: coords.row, w: 1, h: 1 });
      return;
    }

    setIsDrawing(true);
    if (coords) applyToolToCell(coords.row, coords.col);
  };

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPanning) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPan(clampPan(panStartRef.current.panX + dx, panStartRef.current.panY + dy, zoom));
      return;
    }

    const coords = getCanvasCoords(e);
    setHoverCell(coords);

    if (tool === 'select') {
      if (isDraggingFloat && coords) {
        const dx = coords.col - floatDragStartRef.current.col;
        const dy = coords.row - floatDragStartRef.current.row;
        setFloating((prev) =>
          prev
            ? {
                ...prev,
                x: floatDragStartRef.current.origX + dx,
                y: floatDragStartRef.current.origY + dy,
              }
            : null
        );
      } else if (isSelectingRect && coords) {
        const ax = selectAnchorRef.current.col;
        const ay = selectAnchorRef.current.row;
        const minX = Math.min(ax, coords.col);
        const minY = Math.min(ay, coords.row);
        const maxX = Math.max(ax, coords.col);
        const maxY = Math.max(ay, coords.row);
        setSelectionRect({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 });
      }
      return;
    }

    if (!isDrawing || tool === 'bucket' || tool === 'replace' || tool === 'dropper' || tool === 'pan') return;
    if (coords) applyToolToCell(coords.row, coords.col);
  };

  const handleViewportMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
    }
    if (isSelectingRect) {
      setIsSelectingRect(false);
    }
    if (isDraggingFloat) {
      setIsDraggingFloat(false);
    }
    if (isDrawing) {
      setIsDrawing(false);
      pushHistory(currentGrid);
    }
  };

  const handleViewportMouseLeave = () => {
    setHoverCell(null);
    handleViewportMouseUp();
  };

  const isHoverInsideSelection = Boolean(
    tool === 'select' &&
      hoverCell &&
      ((floating &&
        hoverCell.col >= floating.x &&
        hoverCell.col < floating.x + floating.w &&
        hoverCell.row >= floating.y &&
        hoverCell.row < floating.y + floating.h) ||
        (selectionRect &&
          hoverCell.col >= selectionRect.x &&
          hoverCell.col < selectionRect.x + selectionRect.w &&
          hoverCell.row >= selectionRect.y &&
          hoverCell.row < selectionRect.y + selectionRect.h))
  );

  const viewportCursor = isPanning || isDraggingFloat
    ? 'cursor-grabbing'
    : tool === 'pan' || isSpacePressed
    ? 'cursor-grab'
    : isHoverInsideSelection
    ? 'cursor-move'
    : 'cursor-crosshair';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col items-center w-full">
      {/* Top Toolbar Row 1: Drawing Tools + Symmetry/Grid + Undo/Redo */}
      <div className="w-full flex items-center justify-between mb-2.5 flex-wrap gap-2">
        {/* Drawing Tools */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => handleSelectToolChange('pencil')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'pencil' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="ペン (Pencil)"
          >
            <Paintbrush className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleSelectToolChange('eraser')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'eraser' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="消しゴム (Eraser / Color 0)"
          >
            <Eraser className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleSelectToolChange('bucket')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'bucket' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="塗りつぶし (Fill Bucket)"
          >
            <PaintBucket className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleSelectToolChange('replace')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'replace' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="一括色置換 (Color Replace)"
          >
            <Replace className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleSelectToolChange('dropper')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'dropper' ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="スポイト (Eyedropper)"
          >
            <Pipette className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleSelectToolChange('select')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'select' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="範囲選択・移動・コピペ (Marquee Select / Ctrl+C, Ctrl+V)"
          >
            <BoxSelect className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-slate-800 mx-0.5" />
          <button
            onClick={() => handleSelectToolChange('pan')}
            className={`p-1.5 rounded-md transition-all ${
              tool === 'pan' || isSpacePressed ? 'bg-cyan-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
            title="手のひら / パン移動 (Spaceキー押しながらドラッグでも移動可)"
          >
            <Hand className="w-4 h-4" />
          </button>
        </div>

        {/* Symmetry & Grid Toggles */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => setSymmetry(!symmetry)}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${
              symmetry ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'text-slate-400 hover:text-white'
            }`}
            title="左右対称モード (Mirror Symmetry)"
          >
            <Columns className="w-3.5 h-3.5" />
            <span>対称</span>
          </button>
          <button
            onClick={() => setShowGrid(!showGrid)}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${
              showGrid ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-white'
            }`}
            title="グリッド表示切替"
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
            title="元に戻す (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={redo}
            disabled={historyStep >= history.length - 1}
            className="p-1.5 rounded-md text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:text-slate-400"
            title="やり直し (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top Toolbar Row 2: Zoom Controls + Size Switcher + Image Import + Blank Canvas */}
      <div className="w-full flex items-center justify-between mb-3 flex-wrap gap-2">
        {/* Zoom Controls */}
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => handleZoomStep('out')}
            disabled={zoom <= MIN_ZOOM}
            className="p-1 rounded text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
            title="縮小 (ホイール下)"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="px-1.5 py-0.5 text-[11px] font-mono text-cyan-300 hover:text-white hover:bg-slate-800 rounded min-w-[44px] text-center transition-colors"
            title="クリックでズーム・位置をリセット (100%)"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep('in')}
            disabled={zoom >= MAX_ZOOM}
            className="p-1 rounded text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
            title="拡大 (ホイール上)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetView}
              className="p-1 rounded text-amber-400 hover:text-amber-300 hover:bg-slate-800 transition-colors"
              title="表示位置リセット"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Quick Size Switcher */}
        {onResizeCanvas && (
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            {([8, 16, 32, 64] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onResizeCanvas(s)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-all ${
                  size === s
                    ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={`キャンバスを ${s}x${s} に変更`}
              >
                {s}x{s}
              </button>
            ))}
          </div>
        )}

        {/* Image Import & Blank Canvas Actions */}
        <div className="flex items-center gap-1.5">
          {onOpenImageImport && (
            <button
              type="button"
              onClick={onOpenImageImport}
              className="flex items-center gap-1 px-2.5 py-1 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 hover:text-white rounded-lg text-xs font-semibold border border-cyan-500/40 transition-all shadow-sm"
              title="画像を読み込んでドット絵変換（画面どこからでも Ctrl+V でクリップボード画像を即貼付可）"
            >
              <ImagePlus className="w-3.5 h-3.5 text-cyan-400" />
              <span>画像読込</span>
              <span className="text-[9px] font-mono px-1 py-0.2 bg-cyan-950/80 border border-cyan-500/30 rounded text-cyan-300">
                Ctrl+V
              </span>
            </button>
          )}
          {onNewBlankCanvas && (
            <button
              type="button"
              onClick={onNewBlankCanvas}
              className="flex items-center gap-1 px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-white rounded-lg text-xs font-semibold border border-rose-500/30 transition-all shadow-sm"
              title="キャンバスを全消去して白紙から自分で描く"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-rose-400" />
              <span>白紙</span>
            </button>
          )}
        </div>
      </div>

      {/* Selection & Floating Action Bar */}
      {(tool === 'select' || selectionRect || floating) && (
        <div className="w-full mb-3 px-2.5 py-2 bg-amber-950/30 border border-amber-500/40 rounded-lg space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
              <BoxSelect className="w-3.5 h-3.5" />
              {floating ? (
                <span>浮遊中 ({floating.w}×{floating.h})</span>
              ) : selectionRect ? (
                <span>選択中 ({selectionRect.w}×{selectionRect.h})</span>
              ) : (
                <span className="text-slate-300 font-normal">ドラッグで範囲選択 / 内側ドラッグで移動</span>
              )}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(selectionRect || floating) && (
                <>
                  <button
                    type="button"
                    onClick={handleCopySelection}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                    title="コピー (Ctrl+C)"
                  >
                    <Copy className="w-3 h-3" />
                    <span>コピー</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlipSelection('h')}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                    title="選択範囲を左右反転"
                  >
                    <FlipVertical2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlipSelection('v')}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                    title="選択範囲を上下反転"
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotateSelection90('ccw')}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300"
                    title="選択範囲を左90°回転 (ロスレス)"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotateSelection90('cw')}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300"
                    title="選択範囲を右90°回転 (ロスレス)"
                  >
                    <RotateCw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleFillSelection}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300"
                    title="選択範囲を選択中の色で塗りつぶし"
                  >
                    <PaintBucket className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelection}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-rose-300"
                    title="選択範囲を削除 (Delete)"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}

              {clipboard && (
                <button
                  type="button"
                  onClick={handlePasteSelection}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200"
                  title="貼り付け (Ctrl+V)"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  <span>貼付</span>
                </button>
              )}

              {floating && (
                <>
                  <button
                    type="button"
                    onClick={commitFloating}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                    title="位置を確定 (Enter)"
                  >
                    <Check className="w-3 h-3" />
                    <span>確定</span>
                  </button>
                  <button
                    type="button"
                    onClick={cancelSelection}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="キャンセル (Esc)"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Non-destructive RotSprite Arbitrary-Angle Slider */}
          {(selectionRect || floating) && (
            <div className="flex items-center gap-2 pt-1.5 border-t border-amber-500/20">
              <span className="text-[10px] font-mono text-amber-200/90 shrink-0">自由回転</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={floating?.angleDeg ?? 0}
                onChange={(e) => handleRotateSelectionAngle(Number(e.target.value))}
                className="flex-1 accent-amber-400 h-1 bg-slate-800 rounded-lg cursor-pointer"
                title="RotSprite方式で選択範囲を任意の角度に回転（0°に戻せば元ドット完全復元）"
              />
              <span className="text-[10px] font-mono text-amber-300 w-9 text-right shrink-0">
                {floating?.angleDeg ?? 0}°
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                {([-15, 0, 15] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => handleRotateSelectionAngle(deg)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-colors ${
                      (floating?.angleDeg ?? 0) === deg
                        ? 'bg-amber-500/30 border-amber-400 text-amber-100 font-bold'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {deg > 0 ? `+${deg}°` : `${deg}°`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Trace Overlay Control Bar (Visible only when a trace image is loaded) */}
      {traceOverlay && onUpdateTraceOverlay && (
        <div className="w-full mb-3 px-3 py-1.5 bg-cyan-950/40 border border-cyan-500/30 rounded-lg flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-2">
            <span className="text-cyan-300 font-semibold flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              下絵トレース
            </span>
            <button
              type="button"
              onClick={() => onUpdateTraceOverlay({ ...traceOverlay, visible: !traceOverlay.visible })}
              className={`p-1 rounded border transition-colors ${
                traceOverlay.visible
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-500'
              }`}
              title={traceOverlay.visible ? '下絵を非表示' : '下絵を表示'}
            >
              {traceOverlay.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onUpdateTraceOverlay({ ...traceOverlay, abovePixels: !traceOverlay.abovePixels })}
              className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300 hover:text-white"
              title="下絵の表示レイヤー順（ドットの下 / ドットの上）を切り替え"
            >
              {traceOverlay.abovePixels ? '最前面' : '背面'}
            </button>
          </div>
          <div className="flex items-center gap-2 flex-1 max-w-[160px]">
            <span className="text-[10px] text-slate-400 font-mono">透過</span>
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={traceOverlay.opacity}
              onChange={(e) => onUpdateTraceOverlay({ ...traceOverlay, opacity: Number(e.target.value) })}
              className="w-full accent-cyan-400 h-1 bg-slate-800 rounded-lg cursor-pointer"
            />
            <span className="text-[10px] text-cyan-300 font-mono w-7 text-right">
              {Math.round(traceOverlay.opacity * 100)}%
            </span>
          </div>
          <button
            type="button"
            onClick={() => onUpdateTraceOverlay(null)}
            className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
            title="下絵を解除"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Zoomable & Pannable Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleViewportMouseMove}
        onMouseUp={handleViewportMouseUp}
        onMouseLeave={handleViewportMouseLeave}
        onContextMenu={(e) => e.preventDefault()}
        style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
        className={`relative border-4 border-slate-800 rounded-xl overflow-hidden shadow-2xl bg-slate-950 select-none ${viewportCursor}`}
      >
        <div
          style={{
            width: VIEWPORT_SIZE,
            height: VIEWPORT_SIZE,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          <canvas
            ref={canvasRef}
            width={INTERNAL_CANVAS_SIZE}
            height={INTERNAL_CANVAS_SIZE}
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
            className="pixelated block pointer-events-none"
          />
        </div>
      </div>

      {/* Canvas Footer Status Bar (Outside Canvas - Zero Obstruction) */}
      <div
        style={{ width: VIEWPORT_SIZE }}
        className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-400 px-1"
      >
        <span className="text-slate-300">
          {hoverCell ? `X:${hoverCell.col}  Y:${hoverCell.row}` : `${size}×${size} px`}
        </span>
        <span>
          {zoom > 1 ? `🔍 ${Math.round(zoom * 100)}% • Space+ドラッグで移動` : 'ホイール拡大 / Space移動'}
        </span>
      </div>

      {/* Frame Switcher Bar */}
      <div className="w-full mt-3 flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 flex-wrap gap-2">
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
              onClick={async () => {
                const wasOverwrite = isSavedInLibrary;
                await onSaveToLibrary();
                setSaveToast(wasOverwrite ? 'overwrite' : 'new');
                setTimeout(() => setSaveToast(null), 2000);
              }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border transition-all ${
                saveToast
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                  : isSavedInLibrary
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
                  : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
              }`}
              title={isSavedInLibrary ? '同じIDの保管データを上書き更新します' : '保管庫へ新規保存します'}
            >
              <span>
                {saveToast === 'overwrite'
                  ? '✓ 上書き保存しました！'
                  : saveToast === 'new'
                  ? '✓ 保管しました！'
                  : isSavedInLibrary
                  ? '💾 上書き保存'
                  : '⭐ 保管庫に保存'}
              </span>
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
