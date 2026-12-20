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
import { PaletteColor } from './types/pyxel';
import { saveSpriteToLibrary, saveSoundToLibrary } from './services/api';
import { usePaletteState } from './hooks/usePaletteState';
import { useMlStudio } from './hooks/useMlStudio';
import { useSpriteEditor } from './hooks/useSpriteEditor';
import { cloneGrid, resizeFrameGrid } from './utils/gridOps';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'sprite' | 'sound' | 'library' | 'export'>('sprite');
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isImageImportOpen, setIsImageImportOpen] = useState<boolean>(false);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [traceOverlay, setTraceOverlay] = useState<TraceOverlayConfig | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const mlStudio = useMlStudio(setBannerNotice);
  const paletteState = usePaletteState();
  const editor = useSpriteEditor(setBannerNotice, (loadedSp) => {
    const palToUse = paletteState.applyExternalPalette(loadedSp.palette);
    if (loadedSp.frames && loadedSp.frames[0]) {
      mlStudio.captureBeforeSnapshot(loadedSp.frames[0], palToUse, loadedSp.size, false);
    }
  });

  // Keep sprite.palette synced whenever user edits palette colors or presets
  useEffect(() => {
    editor.syncSpritePalette(paletteState.currentPalette);
  }, [paletteState.currentPalette, editor.syncSpritePalette]);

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

  // Image Import -> Pixelized Grid Handler
  const handleImportPixels = (
    grid: number[][],
    targetSize: 8 | 16 | 32 | 64,
    applyAllFrames: boolean,
    fileName: string,
    alsoTrace?: TraceOverlayConfig | null,
    extractedPalette?: PaletteColor[] | null
  ) => {
    const sprite = editor.sprite;
    if (!sprite) return;
    const newFrames = applyAllFrames
      ? [0, 1, 2, 3].map(() => cloneGrid(grid))
      : sprite.frames.map((frame, idx) =>
          idx === editor.currentFrameIdx
            ? cloneGrid(grid)
            : resizeFrameGrid(frame, sprite.size, targetSize)
        );

    const activePal =
      extractedPalette && extractedPalette.length > 0
        ? paletteState.applyExternalPalette(extractedPalette)
        : paletteState.currentPalette;

    editor.setSprite({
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
    editor.setIsSpriteNameEdited(false);
    mlStudio.captureBeforeSnapshot(grid, activePal, targetSize, false);
    mlStudio.setLastPolishResult(null);
    if (alsoTrace) {
      setTraceOverlay(alsoTrace);
    }
  };

  // Image Import -> Trace Overlay Only Handler
  const handleSetTraceOnly = (trace: TraceOverlayConfig, targetSize: 8 | 16 | 32 | 64) => {
    if (editor.sprite && editor.sprite.size !== targetSize) {
      editor.handleResizeCanvas(targetSize);
    }
    setTraceOverlay(trace);
  };

  const { sprite, sound } = editor;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenExportModal={() => setIsExportModalOpen(true)}
      />

      <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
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
            <div className="flex items-center justify-between flex-wrap gap-2">
              <PaletteBar
                selectedColorIndex={paletteState.selectedColorIndex}
                onSelectColor={paletteState.setSelectedColorIndex}
                paletteId={paletteState.paletteId}
                onChangePalette={paletteState.handleChangePalettePreset}
                currentPalette={paletteState.currentPalette}
                onUpdatePaletteColor={paletteState.handleUpdatePaletteColor}
                onAddCustomColor={paletteState.handleAddCustomColor}
              />
              <div className="flex items-center gap-2 flex-wrap">
                <label className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 border border-slate-800 focus-within:border-cyan-500/60 rounded-lg text-xs">
                  <Pencil className="w-3 h-3 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={sprite.name || ''}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      editor.setSprite((prev) => (prev ? { ...prev, name: nextName } : prev));
                      editor.setIsSpriteNameEdited(true);
                    }}
                    placeholder="作品タイトル"
                    className="bg-transparent text-slate-100 font-medium focus:outline-none w-36 sm:w-44 placeholder-slate-500"
                    title="作品タイトルを編集（保存・上書き保存時に反映されます）"
                  />
                </label>
                {sprite.engine && (
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono">
                    <span className="text-slate-400">Crafted by:</span>
                    <span
                      className={`font-semibold ${
                        sprite.engine.includes('3.8')
                          ? 'text-purple-300'
                          : sprite.engine.includes('flash')
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {sprite.engine.includes('3.8') && '👑 '}
                      {sprite.engine}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-4">
                <MlStudioPanel
                  mlStatus={mlStudio.mlStatus}
                  isTraining={mlStudio.isTrainingMl}
                  isPolishing={mlStudio.isPolishingMl}
                  hasBeforeSnapshot={Boolean(mlStudio.beforeEditSnapshot)}
                  lastPolishResult={mlStudio.lastPolishResult}
                  polishPreview={mlStudio.polishPreview}
                  previewCounts={mlStudio.previewCounts}
                  onTrainModel={mlStudio.handleTrainMl}
                  onApplyPolish={(opts) => {
                    const currentGrid = sprite.frames[editor.currentFrameIdx];
                    if (!currentGrid) return;
                    mlStudio.handleApplyMlPolish(
                      currentGrid,
                      paletteState.currentPalette,
                      opts,
                      (nextGrid) => editor.handleUpdateFrame(editor.currentFrameIdx, nextGrid)
                    );
                  }}
                  onPreviewPolish={(opts) => {
                    const currentGrid = sprite.frames[editor.currentFrameIdx];
                    if (!currentGrid) return;
                    mlStudio.handlePreviewMlPolish(currentGrid, paletteState.currentPalette, opts);
                  }}
                  onCommitPreview={(retrain) => {
                    mlStudio.commitPolishPreview(
                      paletteState.currentPalette,
                      sprite.name || 'sprite',
                      (nextGrid) => editor.handleUpdateFrame(editor.currentFrameIdx, nextGrid),
                      retrain
                    );
                  }}
                  onCancelPreview={mlStudio.cancelPolishPreview}
                  onCaptureBeforeSnapshot={() => {
                    const g = sprite.frames[editor.currentFrameIdx];
                    if (!g) return;
                    mlStudio.captureBeforeSnapshot(g, paletteState.currentPalette, sprite.size, true);
                  }}
                  onShiftCanvas={editor.handleShiftCanvas}
                  onFlipCanvas={editor.handleFlipCanvas}
                  onRotateCanvas90={editor.handleRotateCanvas90}
                  onAutoOutline={() => editor.handleManualAutoOutline(paletteState.selectedColorIndex)}
                  onGenerateIdleAnim={(style) => {
                    const g = sprite.frames[editor.currentFrameIdx];
                    if (!g) return;
                    mlStudio.handleGenerateIdleAnimation(g, style, editor.handleUpdateAllFrames);
                  }}
                  onAutoShade={(lightDir) => {
                    const g = sprite.frames[editor.currentFrameIdx];
                    if (!g) return;
                    mlStudio.handleAutoShade(g, paletteState.currentPalette, lightDir, (nextGrid) =>
                      editor.handleUpdateFrame(editor.currentFrameIdx, nextGrid)
                    );
                  }}
                  onGenerateTemplate={editor.handleGenerateSprite}
                  isGeneratingTemplate={editor.isGeneratingSprite}
                />
              </div>

              <div className="lg:col-span-5 flex justify-center">
                <PixelCanvas
                  size={sprite.size}
                  frames={sprite.frames}
                  currentFrameIdx={editor.currentFrameIdx}
                  selectedColorIndex={paletteState.selectedColorIndex}
                  palette={paletteState.currentPalette}
                  onUpdateFrame={editor.handleUpdateFrame}
                  onSelectColor={paletteState.setSelectedColorIndex}
                  onChangeFrameIdx={editor.setCurrentFrameIdx}
                  onClearFrame={editor.handleClearFrame}
                  onDuplicateFrame={editor.handleDuplicateFrame}
                  onSaveToLibrary={async () => {
                    const saved = await saveSpriteToLibrary(
                      { ...sprite, palette: paletteState.currentPalette },
                      { preserveExistingName: Boolean(sprite.id) && !editor.isSpriteNameEdited }
                    );
                    editor.setSprite((prev) =>
                      prev ? { ...prev, id: saved.id, name: saved.name || prev.name } : prev
                    );
                    editor.setIsSpriteNameEdited(false);

                    const afterGrid = sprite.frames[editor.currentFrameIdx];
                    if (afterGrid) {
                      await mlStudio.recordSavedEditPair(
                        afterGrid,
                        paletteState.currentPalette,
                        sprite.size,
                        saved.name || sprite.name || 'sprite'
                      );
                    }
                  }}
                  isSavedInLibrary={Boolean(sprite.id)}
                  onResizeCanvas={editor.handleResizeCanvas}
                  onNewBlankCanvas={editor.handleNewBlankCanvas}
                  onOpenImageImport={() => setIsImageImportOpen(true)}
                  traceOverlay={traceOverlay}
                  onUpdateTraceOverlay={setTraceOverlay}
                  previewItems={mlStudio.effectivePreviewItems}
                  isPolishPreviewActive={Boolean(mlStudio.polishPreview)}
                  onCyclePreviewPixel={mlStudio.cyclePreviewPixel}
                />
              </div>

              <div className="lg:col-span-3 space-y-4">
                <AnimationPreview
                  frames={sprite.frames}
                  size={sprite.size}
                  palette={paletteState.currentPalette}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'sound' && (
          <SoundStudio
            currentSound={sound}
            onUpdateSound={editor.setSound}
            onSaveToLibrary={async (snd) => {
              const saved = await saveSoundToLibrary(snd, { preserveExistingName: Boolean(snd.id) });
              editor.setSound((prev) => (prev ? { ...prev, id: saved.id, name: saved.name || prev.name } : prev));
            }}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            onLoadSprite={(savedSp) => {
              editor.setSprite(savedSp);
              editor.setIsSpriteNameEdited(false);
              const palToUse = paletteState.applyExternalPalette(savedSp.palette);
              if (savedSp.frames && savedSp.frames[0]) {
                mlStudio.captureBeforeSnapshot(savedSp.frames[0], palToUse, savedSp.size, false);
              }
              mlStudio.setLastPolishResult(null);
              editor.setCurrentFrameIdx(0);
              setActiveTab('sprite');
            }}
            onLoadSound={(savedSnd) => {
              editor.setSound(savedSnd);
              setActiveTab('sound');
            }}
            onSpriteRenamed={(id, newName) => {
              editor.setSprite((prev) => (prev && prev.id === id ? { ...prev, name: newName } : prev));
              editor.setIsSpriteNameEdited(false);
            }}
            onSpriteDeleted={(id) => {
              editor.setSprite((prev) => (prev && prev.id === id ? { ...prev, id: undefined } : prev));
            }}
            onSoundRenamed={(id, newName) => {
              editor.setSound((prev) => (prev && prev.id === id ? { ...prev, name: newName } : prev));
            }}
            onSoundDeleted={(id) => {
              editor.setSound((prev) => (prev && prev.id === id ? { ...prev, id: undefined } : prev));
            }}
          />
        )}

        {activeTab === 'export' && <CodeSnippetsView sprite={sprite} sound={sound} />}
      </main>

      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        sprite={sprite}
        sound={sound}
        palette={paletteState.currentPalette}
      />

      <ImageImportModal
        isOpen={isImageImportOpen}
        onClose={() => setIsImageImportOpen(false)}
        currentSize={sprite?.size || 32}
        currentFrameIdx={editor.currentFrameIdx}
        palette={paletteState.currentPalette}
        initialFile={pendingImportFile}
        onConsumedInitialFile={() => setPendingImportFile(null)}
        onImportPixels={handleImportPixels}
        onSetTraceOnly={handleSetTraceOnly}
      />
    </div>
  );
};
