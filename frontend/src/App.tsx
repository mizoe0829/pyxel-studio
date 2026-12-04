import React, { useState, useEffect } from 'react';
import { Pencil } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { PaletteBar } from './components/sprite/PaletteBar';
import { PixelCanvas, TraceOverlayConfig } from './components/sprite/PixelCanvas';
import { ImageImportModal } from './components/sprite/ImageImportModal';
import { AnimationPreview } from './components/sprite/AnimationPreview';
import { MlStudioPanel } from './components/sprite/MlStudioPanel';
import { SoundStudio } from './components/sound/SoundStudio';
import { CodeSnippetsView } from './components/export/CodeSnippetsView';
import { ExportModal } from './components/export/ExportModal';
import { LibraryView } from './components/library/LibraryView';
import { SpriteData, SoundData, SpriteGenerateRequest, PaletteColor } from './types/pyxel';
import {
  generateSprite,
  generateSound,
  saveSpriteToLibrary,
  saveSoundToLibrary,
  fetchMlStatus,
  recordMlEditPair,
  trainMlModel,
  applyMlPolish,
  MlStatus,
  MlPolishResult,
} from './services/api';
import { createInitialFrames, PALETTE_PRESETS, PYXEL_PALETTE } from './utils/pyxelConstants';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'sprite' | 'sound' | 'library' | 'export'>('sprite');
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isImageImportOpen, setIsImageImportOpen] = useState<boolean>(false);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [traceOverlay, setTraceOverlay] = useState<TraceOverlayConfig | null>(null);

  // Palette State (Supports Hardware Presets + Custom / Full-RGB Palettes)
  const [paletteId, setPaletteId] = useState<string>('pyxel');
  const [customPalette, setCustomPalette] = useState<PaletteColor[] | null>(null);
  const currentPalette =
    paletteId === 'custom' && customPalette
      ? customPalette
      : PALETTE_PRESETS.find((p) => p.id === paletteId)?.colors || PYXEL_PALETTE;

  const hexToRgbTuple = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  };

  const handleChangePalettePreset = (presetId: string) => {
    setPaletteId(presetId);
    const presetColors = PALETTE_PRESETS.find((p) => p.id === presetId)?.colors || PYXEL_PALETTE;
    if (selectedColorIndex >= presetColors.length) {
      setSelectedColorIndex(1);
    }
    if (sprite) {
      setSprite({ ...sprite, palette: presetColors });
    }
  };

  const handleUpdatePaletteColor = (index: number, hex: string) => {
    if (index <= 0) return;
    const base = currentPalette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] }));
    if (index >= base.length) return;
    base[index] = {
      index,
      hex: hex.toUpperCase(),
      name: hex.toUpperCase(),
      rgb: hexToRgbTuple(hex),
    };
    setCustomPalette(base);
    setPaletteId('custom');
    if (sprite) {
      setSprite({ ...sprite, palette: base });
    }
  };

  const handleAddCustomColor = (hex: string) => {
    const upper = hex.toUpperCase();
    const existingIdx = currentPalette.findIndex((c, idx) => idx > 0 && c.hex.toUpperCase() === upper);
    if (existingIdx !== -1) {
      setSelectedColorIndex(existingIdx);
      return;
    }
    const base = currentPalette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] }));
    const newIdx = base.length;
    base.push({
      index: newIdx,
      hex: upper,
      name: upper,
      rgb: hexToRgbTuple(upper),
    });
    setCustomPalette(base);
    setPaletteId('custom');
    setSelectedColorIndex(newIdx);
    if (sprite) {
      setSprite({ ...sprite, palette: base });
    }
  };

  // Sprite State
  const [sprite, setSprite] = useState<SpriteData | null>(null);
  const [isSpriteNameEdited, setIsSpriteNameEdited] = useState<boolean>(false);
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(8); // Default Red
  const [isGeneratingSprite, setIsGeneratingSprite] = useState<boolean>(false);

  // Sound State
  const [sound, setSound] = useState<SoundData | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Local Python Self-Learning ML State
  const [mlStatus, setMlStatus] = useState<MlStatus | null>(null);
  const [isTrainingMl, setIsTrainingMl] = useState<boolean>(false);
  const [isPolishingMl, setIsPolishingMl] = useState<boolean>(false);
  const [lastPolishResult, setLastPolishResult] = useState<MlPolishResult | null>(null);
  const [beforeEditSnapshot, setBeforeEditSnapshot] = useState<{
    grid: number[][];
    palette: PaletteColor[];
    size: number;
  } | null>(null);

  // Load initial ML status on mount
  useEffect(() => {
    fetchMlStatus().then(setMlStatus).catch(() => {});
  }, []);

  // Global Ctrl+V clipboard image paste & window drag-and-drop -> instant ImageImportModal
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement;
      return (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.getAttribute('contenteditable') === 'true')
      );
    };

    const openModalWithImageFile = (file: File) => {
      setPendingImportFile(file);
      setActiveTab('sprite');
      setIsImageImportOpen(true);
    };

    const handleGlobalPaste = (e: ClipboardEvent) => {
      // When modal is already open, ImageImportModal handles paste directly
      if (isImageImportOpen || isInputFocused()) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, '0');
            const name = `clipboard_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
            openModalWithImageFile(new File([blob], name, { type: blob.type }));
          }
          break;
        }
      }
    };

    const handleGlobalDragOver = (e: DragEvent) => {
      if (isImageImportOpen) return;
      if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    };

    const handleGlobalDrop = (e: DragEvent) => {
      if (isImageImportOpen) return;
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/')) {
        e.preventDefault();
        openModalWithImageFile(file);
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    window.addEventListener('dragover', handleGlobalDragOver);
    window.addEventListener('drop', handleGlobalDrop);
    return () => {
      window.removeEventListener('paste', handleGlobalPaste);
      window.removeEventListener('dragover', handleGlobalDragOver);
      window.removeEventListener('drop', handleGlobalDrop);
    };
  }, [isImageImportOpen]);

  // Initial generation on first load
  useEffect(() => {
    const initDefaults = async () => {
      try {
        setIsGeneratingSprite(true);
        const [initialSprite, initialSound] = await Promise.all([
          generateSprite({
            archetype: 'character',
            theme: 'classic',
            size: 16,
            symmetry: true,
            density: 0.65,
            generate_animation: true,
          }),
          generateSound({
            preset: 'coin',
          })
        ]);
        setSprite(initialSprite);
        setSound(initialSound);
      } catch (err) {
        console.warn('Initial generation fallback:', err);
        // Fallback placeholder frames if backend starting up
        setSprite({
          id: undefined,
          name: 'hero_sprite',
          archetype: 'character',
          theme: 'classic',
          width: 16,
          height: 16,
          size: 16,
          frames: createInitialFrames(16),
          palette: [],
          code_snippet: 'pyxel.blt(0, 0, 0, 0, 0, 16, 16, 0)'
        });
      } finally {
        setIsGeneratingSprite(false);
      }
    };

    initDefaults();
  }, []);

  // Sprite Generation Handler
  const handleGenerateSprite = async (req: SpriteGenerateRequest) => {
    setIsGeneratingSprite(true);
    setBannerNotice(null);
    console.info(
      `%c[Pyxel Studio] 🚀 スプライト生成リクエスト: "${req.prompt || req.archetype}" (Mode: ${req.model_mode || 'masterpiece'})`,
      'color: #38bdf8; font-weight: bold; font-size: 11px;'
    );
    try {
      const result = await generateSprite(req);
      setSprite(result);
      setIsSpriteNameEdited(false);
      setCurrentFrameIdx(0);
      if (result.message) {
        setBannerNotice(result.message);
      }
    } catch (err) {
      console.error(
        `%c[Pyxel Studio] ❌ スプライト生成失敗: ${err}`,
        'background: #881337; color: #fecdd3; padding: 4px 8px; border-radius: 4px; font-weight: bold;'
      );
      alert('スプライトの生成に失敗しました。コンソールをご確認ください。');
    } finally {
      setIsGeneratingSprite(false);
    }
  };

  // Canvas Frame Manipulation Handlers
  const handleUpdateFrame = (frameIdx: number, newGrid: number[][]) => {
    if (!sprite) return;
    const newFrames = [...sprite.frames];
    newFrames[frameIdx] = newGrid;
    setSprite({
      ...sprite,
      frames: newFrames,
    });
  };

  const handleClearFrame = (frameIdx: number) => {
    if (!sprite) return;
    const blank = Array(sprite.size).fill(0).map(() => Array(sprite.size).fill(0));
    handleUpdateFrame(frameIdx, blank);
  };

  // Reset entire canvas to clean slate for hand-drawing
  const handleNewBlankCanvas = () => {
    if (!sprite) return;
    if (!confirm('キャンバスをクリアして、白紙から自分で描き始めますか？')) return;
    const blankFrames = [
      Array(sprite.size).fill(0).map(() => Array(sprite.size).fill(0)),
      Array(sprite.size).fill(0).map(() => Array(sprite.size).fill(0)),
      Array(sprite.size).fill(0).map(() => Array(sprite.size).fill(0)),
      Array(sprite.size).fill(0).map(() => Array(sprite.size).fill(0)),
    ];
    setSprite({
      ...sprite,
      id: undefined,
      name: 'my_pixel_art',
      engine: '手描き (Handcrafted)',
      frames: blankFrames,
      message: undefined,
    });
    setIsSpriteNameEdited(false);
    setCurrentFrameIdx(0);
  };

  const handleDuplicateFrame = (fromIdx: number, toIdx: number) => {
    if (!sprite) return;
    const copied = JSON.parse(JSON.stringify(sprite.frames[fromIdx]));
    handleUpdateFrame(toIdx, copied);
  };

  // Canvas Size Rescaling / Conversion Handler (8x8 <-> 16x16 <-> 32x32 <-> 64x64)
  const handleResizeCanvas = (newSize: 8 | 16 | 32 | 64) => {
    if (!sprite || sprite.size === newSize) return;
    const oldSize = sprite.size;

    const resizedFrames = sprite.frames.map((frame) => {
      const newGrid = Array(newSize).fill(0).map(() => Array(newSize).fill(0));
      if (newSize > oldSize) {
        // Upscale with pixel-perfect repetition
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
        // Downscale with nearest center sampling
        const factor = oldSize / newSize;
        for (let r = 0; r < newSize; r++) {
          for (let c = 0; c < newSize; c++) {
            newGrid[r][c] = frame[Math.floor(r * factor)]?.[Math.floor(c * factor)] ?? 0;
          }
        }
      }
      return newGrid;
    });

    setSprite({
      ...sprite,
      size: newSize,
      width: newSize,
      height: newSize,
      frames: resizedFrames,
    });
  };

  // Helper to resize a single frame cleanly
  const resizeFrameGrid = (frame: number[][], oldSize: number, newSize: number): number[][] => {
    if (oldSize === newSize) return frame.map((row) => [...row]);
    const newGrid = Array(newSize).fill(0).map(() => Array(newSize).fill(0));
    if (newSize > oldSize) {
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
      const factor = oldSize / newSize;
      for (let r = 0; r < newSize; r++) {
        for (let c = 0; c < newSize; c++) {
          newGrid[r][c] = frame[Math.floor(r * factor)]?.[Math.floor(c * factor)] ?? 0;
        }
      }
    }
    return newGrid;
  };

  // Image Import -> Pixelized Grid Handler
  const handleImportPixels = (
    grid: number[][],
    targetSize: 8 | 16 | 32 | 64,
    applyAllFrames: boolean,
    fileName: string,
    alsoTrace?: TraceOverlayConfig | null,
    extractedPalette?: PaletteColor[] | null
  ) => {
    if (!sprite) return;
    const newFrames = applyAllFrames
      ? [0, 1, 2, 3].map(() => grid.map((row) => [...row]))
      : sprite.frames.map((frame, idx) =>
          idx === currentFrameIdx
            ? grid.map((row) => [...row])
            : resizeFrameGrid(frame, sprite.size, targetSize)
        );

    const activePal = extractedPalette && extractedPalette.length > 0 ? extractedPalette : currentPalette;
    if (extractedPalette && extractedPalette.length > 0) {
      setCustomPalette(extractedPalette);
      setPaletteId('custom');
      setSelectedColorIndex(1);
    }

    setSprite({
      ...sprite,
      id: undefined,
      name: fileName || sprite.name,
      size: targetSize,
      width: targetSize,
      height: targetSize,
      frames: newFrames,
      palette: activePal,
      engine: extractedPalette ? `画像取込 (${extractedPalette.length - 1}色RGB)` : '画像取込 (Image-to-Pixel)',
      message: undefined,
    });
    setIsSpriteNameEdited(false);
    // Auto-capture raw imported pixels as "Before" snapshot for self-learning when user polishes & saves!
    setBeforeEditSnapshot({
      grid: grid.map((row) => [...row]),
      palette: activePal.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] })),
      size: targetSize,
    });
    setLastPolishResult(null);
    if (alsoTrace) {
      setTraceOverlay(alsoTrace);
    }
  };

  // --- Local ML & Precision Transform Handlers ---
  const handleTrainMl = async () => {
    setIsTrainingMl(true);
    setBannerNotice(null);
    try {
      const updated = await trainMlModel();
      setMlStatus(updated);
      setBannerNotice(
        `ローカルMLモデル v${updated.model_version} の学習が完了しました！（検証精度: ${updated.validation_accuracy}% / ${updated.total_patches.toLocaleString()}パッチ / ${updated.train_duration_ms}ms）`
      );
    } catch (err: any) {
      alert(`学習に失敗しました: ${err?.message || err}`);
    } finally {
      setIsTrainingMl(false);
    }
  };

  const handleApplyMlPolish = async (opts: {
    confidence: number;
    enable_erase: boolean;
    enable_snap: boolean;
    enable_outline: boolean;
  }) => {
    if (!sprite) return;
    const currentGrid = sprite.frames[currentFrameIdx];
    if (!currentGrid) return;
    setIsPolishingMl(true);
    try {
      const res = await applyMlPolish(currentGrid, currentPalette, opts);
      setLastPolishResult(res);
      if (res.total_changed > 0) {
        handleUpdateFrame(currentFrameIdx, res.grid);
      }
      // Refresh ML status (in case auto-bootstrap training ran on first polish)
      fetchMlStatus().then(setMlStatus).catch(() => {});
    } catch (err: any) {
      alert(`自動仕上げに失敗しました: ${err?.message || err}`);
    } finally {
      setIsPolishingMl(false);
    }
  };

  const handleCaptureBeforeSnapshot = () => {
    if (!sprite) return;
    const g = sprite.frames[currentFrameIdx];
    if (!g) return;
    setBeforeEditSnapshot({
      grid: g.map((row) => [...row]),
      palette: currentPalette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] })),
      size: sprite.size,
    });
    setBannerNotice('現在のキャンバスを「手直し前 (Before)」として記憶しました。修正後に保存すると差分を学習データへ自動登録します。');
  };

  const handleShiftCanvas = (dx: number, dy: number) => {
    if (!sprite) return;
    const s = sprite.size;
    const g = sprite.frames[currentFrameIdx];
    if (!g) return;
    const next = Array(s)
      .fill(0)
      .map((_, r) =>
        Array(s)
          .fill(0)
          .map((__, c) => {
            const sr = r - dy;
            const sc = c - dx;
            return sr >= 0 && sr < s && sc >= 0 && sc < s ? g[sr][sc] : 0;
          })
      );
    handleUpdateFrame(currentFrameIdx, next);
  };

  const handleFlipCanvas = (axis: 'h' | 'v') => {
    if (!sprite) return;
    const g = sprite.frames[currentFrameIdx];
    if (!g) return;
    const next =
      axis === 'h'
        ? g.map((row) => [...row].reverse())
        : [...g].reverse().map((row) => [...row]);
    handleUpdateFrame(currentFrameIdx, next);
  };

  const handleManualAutoOutline = () => {
    if (!sprite) return;
    const s = sprite.size;
    const g = sprite.frames[currentFrameIdx];
    if (!g) return;
    const outlineColor = selectedColorIndex === 0 ? 1 : selectedColorIndex;
    const next = g.map((row) => [...row]);
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (let r = 0; r < s; r++) {
      for (let c = 0; c < s; c++) {
        if (g[r][c] === 0) {
          const touchesOpaque = dirs.some(([dr, dc]) => {
            const nr = r + dr;
            const nc = c + dc;
            return nr >= 0 && nr < s && nc >= 0 && nc < s && g[nr][nc] !== 0;
          });
          if (touchesOpaque) {
            next[r][c] = outlineColor;
          }
        }
      }
    }
    handleUpdateFrame(currentFrameIdx, next);
  };

  // Image Import -> Trace Overlay Only Handler
  const handleSetTraceOnly = (trace: TraceOverlayConfig, targetSize: 8 | 16 | 32 | 64) => {
    if (sprite && sprite.size !== targetSize) {
      handleResizeCanvas(targetSize);
    }
    setTraceOverlay(trace);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenExportModal={() => setIsExportModalOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
        {/* Status / ML Notice Banner */}
        {bannerNotice && (
          <div className="mb-4 p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-200 text-xs flex items-center justify-between shadow-lg">
            <span>🧠 {bannerNotice}</span>
            <button
              onClick={() => setBannerNotice(null)}
              className="text-cyan-400 hover:text-white ml-2 text-sm font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {activeTab === 'sprite' && sprite && (
          <div className="space-y-6">
            {/* Status Bar (Active Engine & Palette) */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <PaletteBar
                selectedColorIndex={selectedColorIndex}
                onSelectColor={setSelectedColorIndex}
                paletteId={paletteId}
                onChangePalette={handleChangePalettePreset}
                currentPalette={currentPalette}
                onUpdatePaletteColor={handleUpdatePaletteColor}
                onAddCustomColor={handleAddCustomColor}
              />
              <div className="flex items-center gap-2 flex-wrap">
                <label className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 border border-slate-800 focus-within:border-cyan-500/60 rounded-lg text-xs">
                  <Pencil className="w-3 h-3 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={sprite.name || ''}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setSprite((prev) => (prev ? { ...prev, name: nextName } : prev));
                      setIsSpriteNameEdited(true);
                    }}
                    placeholder="作品タイトル"
                    className="bg-transparent text-slate-100 font-medium focus:outline-none w-36 sm:w-44 placeholder-slate-500"
                    title="作品タイトルを編集（保存・上書き保存時に反映されます）"
                  />
                </label>
                {sprite.engine && (
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono">
                    <span className="text-slate-400">Crafted by:</span>
                    <span className={`font-semibold ${
                      sprite.engine.includes('3.8')
                        ? 'text-purple-300'
                        : sprite.engine.includes('flash')
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}>
                      {sprite.engine.includes('3.8') && '👑 '}
                      {sprite.engine}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Studio Workspace: Left (Generator) / Center (Editor) / Right (Preview) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Local Self-Learning ML Studio */}
              <div className="lg:col-span-4 space-y-4">
                <MlStudioPanel
                  mlStatus={mlStatus}
                  isTraining={isTrainingMl}
                  isPolishing={isPolishingMl}
                  hasBeforeSnapshot={Boolean(beforeEditSnapshot)}
                  lastPolishResult={lastPolishResult}
                  onTrainModel={handleTrainMl}
                  onApplyPolish={handleApplyMlPolish}
                  onCaptureBeforeSnapshot={handleCaptureBeforeSnapshot}
                  onShiftCanvas={handleShiftCanvas}
                  onFlipCanvas={handleFlipCanvas}
                  onAutoOutline={handleManualAutoOutline}
                  onGenerateTemplate={handleGenerateSprite}
                  isGeneratingTemplate={isGeneratingSprite}
                />
              </div>

              {/* Center Column: Interactive Pixel Canvas */}
              <div className="lg:col-span-5 flex justify-center">
                <PixelCanvas
                  size={sprite.size}
                  frames={sprite.frames}
                  currentFrameIdx={currentFrameIdx}
                  selectedColorIndex={selectedColorIndex}
                  palette={currentPalette}
                  onUpdateFrame={handleUpdateFrame}
                  onSelectColor={setSelectedColorIndex}
                  onChangeFrameIdx={setCurrentFrameIdx}
                  onClearFrame={handleClearFrame}
                  onDuplicateFrame={handleDuplicateFrame}
                  onSaveToLibrary={async () => {
                    if (!sprite) return;
                    const saved = await saveSpriteToLibrary(
                      { ...sprite, palette: currentPalette },
                      { preserveExistingName: Boolean(sprite.id) && !isSpriteNameEdited }
                    );
                    setSprite((prev) =>
                      prev ? { ...prev, id: saved.id, name: saved.name || prev.name } : prev
                    );
                    setIsSpriteNameEdited(false);

                    // If a "Before" snapshot exists with matching dimensions and actual edits, auto-record ML training pair!
                    const afterGrid = sprite.frames[currentFrameIdx];
                    if (beforeEditSnapshot && afterGrid && beforeEditSnapshot.size === sprite.size) {
                      try {
                        const rec = await recordMlEditPair(
                          beforeEditSnapshot.grid,
                          afterGrid,
                          currentPalette,
                          saved.name || sprite.name || 'sprite'
                        );
                        if (rec.recorded) {
                          setBannerNotice(
                            `手直し差分（${rec.diff_pixels}px）を自己学習データセットへ自動登録しました！（計 ${rec.total_pairs} ペア）`
                          );
                        }
                        // Refresh snapshot to newly saved state & update ML counts
                        setBeforeEditSnapshot({
                          grid: afterGrid.map((row) => [...row]),
                          palette: currentPalette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] })),
                          size: sprite.size,
                        });
                        fetchMlStatus().then(setMlStatus).catch(() => {});
                      } catch {
                        // Non-blocking ML telemetry failure
                      }
                    } else {
                      fetchMlStatus().then(setMlStatus).catch(() => {});
                    }
                  }}
                  isSavedInLibrary={Boolean(sprite.id)}
                  onResizeCanvas={handleResizeCanvas}
                  onNewBlankCanvas={handleNewBlankCanvas}
                  onOpenImageImport={() => setIsImageImportOpen(true)}
                  traceOverlay={traceOverlay}
                  onUpdateTraceOverlay={setTraceOverlay}
                />
              </div>

              {/* Right Column: 60FPS / 8FPS Animation Preview */}
              <div className="lg:col-span-3 space-y-4">
                <AnimationPreview
                  frames={sprite.frames}
                  size={sprite.size}
                  palette={currentPalette}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'sound' && (
          <SoundStudio
            currentSound={sound}
            onUpdateSound={setSound}
            onSaveToLibrary={async (snd) => {
              const saved = await saveSoundToLibrary(snd, { preserveExistingName: Boolean(snd.id) });
              setSound((prev) => (prev ? { ...prev, id: saved.id, name: saved.name || prev.name } : prev));
            }}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            onLoadSprite={(savedSp) => {
              setSprite(savedSp);
              setIsSpriteNameEdited(false);
              const palToUse = savedSp.palette && savedSp.palette.length > 0 ? savedSp.palette : PYXEL_PALETTE;
              if (savedSp.palette && savedSp.palette.length > 0) {
                setCustomPalette(savedSp.palette);
                setPaletteId('custom');
                setSelectedColorIndex(1);
              } else {
                setPaletteId('pyxel');
              }
              if (savedSp.frames && savedSp.frames[0]) {
                setBeforeEditSnapshot({
                  grid: savedSp.frames[0].map((row) => [...row]),
                  palette: palToUse.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] })),
                  size: savedSp.size,
                });
              }
              setLastPolishResult(null);
              setCurrentFrameIdx(0);
              setActiveTab('sprite');
            }}
            onLoadSound={(savedSnd) => {
              setSound(savedSnd);
              setActiveTab('sound');
            }}
            onSpriteRenamed={(id, newName) => {
              setSprite((prev) => (prev && prev.id === id ? { ...prev, name: newName } : prev));
              setIsSpriteNameEdited(false);
            }}
            onSpriteDeleted={(id) => {
              setSprite((prev) => (prev && prev.id === id ? { ...prev, id: undefined } : prev));
            }}
            onSoundRenamed={(id, newName) => {
              setSound((prev) => (prev && prev.id === id ? { ...prev, name: newName } : prev));
            }}
            onSoundDeleted={(id) => {
              setSound((prev) => (prev && prev.id === id ? { ...prev, id: undefined } : prev));
            }}
          />
        )}

        {activeTab === 'export' && (
          <CodeSnippetsView
            sprite={sprite}
            sound={sound}
          />
        )}
      </main>

      {/* Export Asset Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        sprite={sprite}
        sound={sound}
        palette={currentPalette}
      />

      {/* Image Import & Pixelize Modal */}
      <ImageImportModal
        isOpen={isImageImportOpen}
        onClose={() => setIsImageImportOpen(false)}
        currentSize={sprite?.size || 32}
        currentFrameIdx={currentFrameIdx}
        palette={currentPalette}
        initialFile={pendingImportFile}
        onConsumedInitialFile={() => setPendingImportFile(null)}
        onImportPixels={handleImportPixels}
        onSetTraceOnly={handleSetTraceOnly}
      />
    </div>
  );
};
