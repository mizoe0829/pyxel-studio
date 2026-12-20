import { useState, useEffect, useCallback, useRef } from 'react';
import { SpriteData, SoundData, SpriteGenerateRequest, PaletteColor } from '../types/pyxel';
import { generateSprite, generateSound, fetchSavedSprites } from '../services/api';
import {
  cloneGrid,
  createBlankFrames,
  createBlankGrid,
  resizeFrameGrid,
  shiftGrid,
  flipGrid,
  rotateGrid90,
  applyManualOutline,
} from '../utils/gridOps';

export function useSpriteEditor(
  setBannerNotice: (msg: string | null) => void,
  onInitialSpriteLoaded?: (sp: SpriteData) => void
) {
  const [sprite, setSprite] = useState<SpriteData | null>(null);
  const [sound, setSound] = useState<SoundData | null>(null);
  const [isSpriteNameEdited, setIsSpriteNameEdited] = useState<boolean>(false);
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [isGeneratingSprite, setIsGeneratingSprite] = useState<boolean>(false);

  const onInitLoadedRef = useRef(onInitialSpriteLoaded);
  onInitLoadedRef.current = onInitialSpriteLoaded;

  // Initial load: open latest saved sprite from library, or clean blank canvas if library is empty
  useEffect(() => {
    const initWorkspace = async () => {
      try {
        setIsGeneratingSprite(true);
        const [savedSprites, initialSound] = await Promise.all([
          fetchSavedSprites().catch(() => [] as SpriteData[]),
          generateSound({ preset: 'coin' }).catch(() => null),
        ]);

        if (initialSound) {
          setSound(initialSound);
        }

        if (savedSprites.length > 0 && savedSprites[0]?.frames?.length > 0) {
          const latest = savedSprites[0];
          setSprite(latest);
          onInitLoadedRef.current?.(latest);
        } else {
          setSprite({
            id: undefined,
            name: 'my_pixel_art',
            archetype: 'character',
            theme: 'classic',
            width: 32,
            height: 32,
            size: 32,
            frames: createBlankFrames(32, 4),
            palette: [],
            engine: '手描き (Handcrafted)',
            code_snippet: 'pyxel.blt(0, 0, 0, 0, 0, 32, 32, 0)',
          });
        }
      } catch (err) {
        console.warn('Initial workspace load fallback:', err);
        setSprite({
          id: undefined,
          name: 'my_pixel_art',
          archetype: 'character',
          theme: 'classic',
          width: 32,
          height: 32,
          size: 32,
          frames: createBlankFrames(32, 4),
          palette: [],
          engine: '手描き (Handcrafted)',
          code_snippet: 'pyxel.blt(0, 0, 0, 0, 0, 32, 32, 0)',
        });
      } finally {
        setIsGeneratingSprite(false);
      }
    };

    initWorkspace();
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

  const handleRotateCanvas90 = useCallback(
    (dir: 'cw' | 'ccw') => {
      if (!sprite) return;
      const g = sprite.frames[currentFrameIdx];
      if (!g) return;
      handleUpdateFrame(currentFrameIdx, rotateGrid90(g, dir));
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
    handleRotateCanvas90,
    handleManualAutoOutline,
    syncSpritePalette,
  };
}
