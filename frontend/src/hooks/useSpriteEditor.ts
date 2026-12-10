import { useState, useEffect, useCallback } from 'react';
import { SpriteData, SoundData, SpriteGenerateRequest, PaletteColor } from '../types/pyxel';
import { generateSprite, generateSound } from '../services/api';
import { createInitialFrames } from '../utils/pyxelConstants';
import {
  cloneGrid,
  createBlankFrames,
  createBlankGrid,
  resizeFrameGrid,
  shiftGrid,
  flipGrid,
  applyManualOutline,
} from '../utils/gridOps';

export function useSpriteEditor(setBannerNotice: (msg: string | null) => void) {
  const [sprite, setSprite] = useState<SpriteData | null>(null);
  const [sound, setSound] = useState<SoundData | null>(null);
  const [isSpriteNameEdited, setIsSpriteNameEdited] = useState<boolean>(false);
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [isGeneratingSprite, setIsGeneratingSprite] = useState<boolean>(false);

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
          }),
        ]);
        setSprite(initialSprite);
        setSound(initialSound);
      } catch (err) {
        console.warn('Initial generation fallback:', err);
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
          code_snippet: 'pyxel.blt(0, 0, 0, 0, 0, 16, 16, 0)',
        });
      } finally {
        setIsGeneratingSprite(false);
      }
    };

    initDefaults();
  }, []);

  const handleGenerateSprite = useCallback(
    async (req: SpriteGenerateRequest) => {
      setIsGeneratingSprite(true);
      setBannerNotice(null);
      try {
        const result = await generateSprite(req);
        setSprite(result);
        setIsSpriteNameEdited(false);
        setCurrentFrameIdx(0);
        if (result.message) {
          setBannerNotice(result.message);
        }
      } catch (err) {
        console.error('[Pyxel Studio] Sprite generation failed:', err);
        alert('スプライトの生成に失敗しました。コンソールをご確認ください。');
      } finally {
        setIsGeneratingSprite(false);
      }
    },
    [setBannerNotice]
  );

  const handleUpdateFrame = useCallback((frameIdx: number, newGrid: number[][]) => {
    setSprite((prev) => {
      if (!prev) return prev;
      const newFrames = [...prev.frames];
      newFrames[frameIdx] = newGrid;
      return { ...prev, frames: newFrames };
    });
  }, []);

  const handleUpdateAllFrames = useCallback((newFrames: number[][][]) => {
    setSprite((prev) => (prev ? { ...prev, frames: newFrames } : prev));
  }, []);

  const handleClearFrame = useCallback(
    (frameIdx: number) => {
      if (!sprite) return;
      handleUpdateFrame(frameIdx, createBlankGrid(sprite.size));
    },
    [sprite, handleUpdateFrame]
  );

  const handleNewBlankCanvas = useCallback(() => {
    if (!sprite) return;
    if (!confirm('キャンバスをクリアして、白紙から自分で描き始めますか？')) return;
    setSprite({
      ...sprite,
      id: undefined,
      name: 'my_pixel_art',
      engine: '手描き (Handcrafted)',
      frames: createBlankFrames(sprite.size, 4),
      message: undefined,
    });
    setIsSpriteNameEdited(false);
    setCurrentFrameIdx(0);
  }, [sprite]);

  const handleDuplicateFrame = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (!sprite || !sprite.frames[fromIdx]) return;
      handleUpdateFrame(toIdx, cloneGrid(sprite.frames[fromIdx]));
    },
    [sprite, handleUpdateFrame]
  );

  const handleResizeCanvas = useCallback((newSize: 8 | 16 | 32 | 64) => {
    setSprite((prev) => {
      if (!prev || prev.size === newSize) return prev;
      const resizedFrames = prev.frames.map((frame) => resizeFrameGrid(frame, prev.size, newSize));
      return {
        ...prev,
        size: newSize,
        width: newSize,
        height: newSize,
        frames: resizedFrames,
      };
    });
  }, []);

  const handleShiftCanvas = useCallback(
    (dx: number, dy: number) => {
      if (!sprite) return;
      const g = sprite.frames[currentFrameIdx];
      if (!g) return;
      handleUpdateFrame(currentFrameIdx, shiftGrid(g, dx, dy));
    },
    [sprite, currentFrameIdx, handleUpdateFrame]
  );

  const handleFlipCanvas = useCallback(
    (axis: 'h' | 'v') => {
      if (!sprite) return;
      const g = sprite.frames[currentFrameIdx];
      if (!g) return;
      handleUpdateFrame(currentFrameIdx, flipGrid(g, axis));
    },
    [sprite, currentFrameIdx, handleUpdateFrame]
  );

  const handleManualAutoOutline = useCallback(
    (selectedColorIndex: number) => {
      if (!sprite) return;
      const g = sprite.frames[currentFrameIdx];
      if (!g) return;
      handleUpdateFrame(currentFrameIdx, applyManualOutline(g, selectedColorIndex));
    },
    [sprite, currentFrameIdx, handleUpdateFrame]
  );

  const syncSpritePalette = useCallback((palette: PaletteColor[]) => {
    setSprite((prev) => (prev ? { ...prev, palette } : prev));
  }, []);

  return {
    sprite,
    setSprite,
    sound,
    setSound,
    isSpriteNameEdited,
    setIsSpriteNameEdited,
    currentFrameIdx,
    setCurrentFrameIdx,
    isGeneratingSprite,
    handleGenerateSprite,
    handleUpdateFrame,
    handleUpdateAllFrames,
    handleClearFrame,
    handleNewBlankCanvas,
    handleDuplicateFrame,
    handleResizeCanvas,
    handleShiftCanvas,
    handleFlipCanvas,
    handleManualAutoOutline,
    syncSpritePalette,
  };
}
