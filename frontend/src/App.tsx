import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { PaletteBar } from './components/sprite/PaletteBar';
import { PixelCanvas, TraceOverlayConfig } from './components/sprite/PixelCanvas';
import { ImageImportModal } from './components/sprite/ImageImportModal';
import { AnimationPreview } from './components/sprite/AnimationPreview';
import { GeneratorControls } from './components/sprite/GeneratorControls';
import { SoundStudio } from './components/sound/SoundStudio';
import { CodeSnippetsView } from './components/export/CodeSnippetsView';
import { ExportModal } from './components/export/ExportModal';
import { LibraryView } from './components/library/LibraryView';
import { SpriteData, SoundData, SpriteGenerateRequest, PaletteColor } from './types/pyxel';
import { generateSprite, generateSound, saveSpriteToLibrary, saveSoundToLibrary } from './services/api';
import { createInitialFrames, PALETTE_PRESETS, PYXEL_PALETTE } from './utils/pyxelConstants';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'sprite' | 'sound' | 'library' | 'export'>('sprite');
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isImageImportOpen, setIsImageImportOpen] = useState<boolean>(false);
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
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(8); // Default Red
  const [isGeneratingSprite, setIsGeneratingSprite] = useState<boolean>(false);

  // Sound State
  const [sound, setSound] = useState<SoundData | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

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
    if (alsoTrace) {
      setTraceOverlay(alsoTrace);
    }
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
        {/* Quota / Status Notice Banner */}
        {bannerNotice && (
          <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300 text-xs flex items-center justify-between shadow-lg">
            <span>⚠️ {bannerNotice}</span>
            <button
              onClick={() => setBannerNotice(null)}
              className="text-amber-400 hover:text-white ml-2 text-sm font-bold"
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

            {/* Studio Workspace: Left (Generator) / Center (Editor) / Right (Preview) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Procedural Generator Controls */}
              <div className="lg:col-span-4 space-y-4">
                <GeneratorControls
                  onGenerate={handleGenerateSprite}
                  isLoading={isGeneratingSprite}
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
                    const saved = await saveSpriteToLibrary({ ...sprite, palette: currentPalette });
                    setSprite((prev) => (prev ? { ...prev, id: saved.id } : prev));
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
              const saved = await saveSoundToLibrary(snd);
              setSound((prev) => (prev ? { ...prev, id: saved.id } : prev));
            }}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            onLoadSprite={(savedSp) => {
              setSprite(savedSp);
              if (savedSp.palette && savedSp.palette.length > 0) {
                setCustomPalette(savedSp.palette);
                setPaletteId('custom');
                setSelectedColorIndex(1);
              } else {
                setPaletteId('pyxel');
              }
              setActiveTab('sprite');
            }}
            onLoadSound={(savedSnd) => {
              setSound(savedSnd);
              setActiveTab('sound');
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
        onImportPixels={handleImportPixels}
        onSetTraceOnly={handleSetTraceOnly}
      />
    </div>
  );
};
