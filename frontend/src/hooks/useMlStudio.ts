import { useState, useEffect, useCallback, useMemo } from 'react';
import { PaletteColor } from '../types/pyxel';
import {
  fetchMlStatus,
  recordMlEditPair,
  trainMlModel,
  applyMlPolish,
  previewMlPolish,
  submitMlFeedback,
  generateIdleAnimation,
  applyAutoShading,
  MlStatus,
  MlPolishResult,
  MlPolishPreviewResult,
} from '../services/api';
import { cloneGrid, getMajorityNeighborColor } from '../utils/gridOps';

export interface BeforeEditSnapshot {
  grid: number[][];
  palette: PaletteColor[];
  size: number;
}

export type PreviewOverrideAction = 'snap' | 'erase' | 'reject';

export interface EffectivePreviewItem {
  x: number;
  y: number;
  action: 'snap' | 'erase' | 'outline' | 'reject';
  to_color: number;
  isManual: boolean;
}

export function useMlStudio(setBannerNotice: (msg: string | null) => void) {
  const [mlStatus, setMlStatus] = useState<MlStatus | null>(null);
  const [isTrainingMl, setIsTrainingMl] = useState<boolean>(false);
  const [isPolishingMl, setIsPolishingMl] = useState<boolean>(false);
  const [lastPolishResult, setLastPolishResult] = useState<MlPolishResult | null>(null);
  const [beforeEditSnapshot, setBeforeEditSnapshot] = useState<BeforeEditSnapshot | null>(null);

  // Active Learning Preview State (unified per-pixel override map)
  const [polishPreview, setPolishPreview] = useState<MlPolishPreviewResult | null>(null);
  const [previewBaseGrid, setPreviewBaseGrid] = useState<number[][] | null>(null);
  const [pixelOverrides, setPixelOverrides] = useState<
    Record<string, PreviewOverrideAction | undefined>
  >({});

  const refreshMlStatus = useCallback(() => {
    fetchMlStatus().then(setMlStatus).catch(() => {});
  }, []);

  useEffect(() => {
    refreshMlStatus();
  }, [refreshMlStatus]);

  const captureBeforeSnapshot = useCallback(
    (grid: number[][], palette: PaletteColor[], size: number, notify = false) => {
      setBeforeEditSnapshot({
        grid: cloneGrid(grid),
        palette: palette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] })),
        size,
      });
      if (notify) {
        setBannerNotice(
          '現在のキャンバスを「手直し前 (Before)」として記憶しました。修正後に保存すると差分を学習データへ自動登録します。'
        );
      }
    },
    [setBannerNotice]
  );

  const handleTrainMl = useCallback(async () => {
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
  }, [setBannerNotice]);

  const handleApplyMlPolish = useCallback(
    async (
      currentGrid: number[][],
      currentPalette: PaletteColor[],
      opts: {
        confidence: number;
        enable_erase: boolean;
        enable_snap: boolean;
        enable_outline: boolean;
      },
      onApplyGrid: (nextGrid: number[][]) => void
    ) => {
      setIsPolishingMl(true);
      setPolishPreview(null);
      setPreviewBaseGrid(null);
      setPixelOverrides({});
      try {
        const res = await applyMlPolish(currentGrid, currentPalette, opts);
        setLastPolishResult(res);
        if (res.total_changed > 0) {
          onApplyGrid(res.grid);
        }
        refreshMlStatus();
      } catch (err: any) {
        alert(`自動仕上げに失敗しました: ${err?.message || err}`);
      } finally {
        setIsPolishingMl(false);
      }
    },
    [refreshMlStatus]
  );

  const handlePreviewMlPolish = useCallback(
    async (
      currentGrid: number[][],
      currentPalette: PaletteColor[],
      opts: {
        confidence: number;
        enable_erase: boolean;
        enable_snap: boolean;
        enable_outline: boolean;
      }
    ) => {
      setIsPolishingMl(true);
      setBannerNotice(null);
      try {
        const res = await previewMlPolish(currentGrid, currentPalette, opts);
        setPolishPreview(res);
        setPreviewBaseGrid(cloneGrid(currentGrid));
        setPixelOverrides({});
        setBannerNotice(
          res.changes.length > 0
            ? `プレビュー中（AI提案 ${res.changes.length}px）：ドットをクリックするごとに「補正(黄) → 削除(赤×) → 却下(灰)」へ切替できます。`
            : 'AI提案は 0px でした。ドットをクリックすると「補正 → 削除 → 解除」を直接指定＆学習できます！'
        );
        refreshMlStatus();
      } catch (err: any) {
        alert(`プレビュー生成に失敗しました: ${err?.message || err}`);
      } finally {
        setIsPolishingMl(false);
      }
    },
    [refreshMlStatus, setBannerNotice]
  );

  /**
   * Click-to-cycle per pixel during preview:
   * - Opaque pixel: cycles through [snap (if neighbor color exists), erase, reject/keep]
   * - Transparent pixel with AI outline proposal: cycles [outline, reject]
   */
  const cyclePreviewPixel = useCallback(
    (x: number, y: number) => {
      if (!polishPreview || !previewBaseGrid) return;
      const key = `${x},${y}`;
      const baseColor = previewBaseGrid[y]?.[x] ?? 0;
      const aiChange = polishPreview.changes.find((c) => c.x === x && c.y === y);

      if (!aiChange && baseColor === 0) return;

      setPixelOverrides((prev) => {
        const next = { ...prev };
        const curOverride = prev[key];

        if (aiChange) {
          if (aiChange.action === 'outline' && baseColor === 0) {
            // Outline on transparent cell: outline -> reject -> outline
            if (curOverride === 'reject') {
              delete next[key];
            } else {
              next[key] = 'reject';
            }
            return next;
          }

          // Opaque cell with AI proposal: cycle snap -> erase -> reject -> snap
          const hasSnapTarget =
            aiChange.action === 'snap' || getMajorityNeighborColor(previewBaseGrid, x, y) > 0;
          const currentEffective: 'snap' | 'erase' | 'reject' =
            curOverride || (aiChange.action === 'erase' ? 'erase' : 'snap');

          let nextAction: 'snap' | 'erase' | 'reject';
          if (currentEffective === 'snap') {
            nextAction = 'erase';
          } else if (currentEffective === 'erase') {
            nextAction = 'reject';
          } else {
            nextAction = hasSnapTarget ? 'snap' : 'erase';
          }

          if (nextAction === aiChange.action) {
            delete next[key];
          } else {
            next[key] = nextAction;
          }
          return next;
        }

        // Non-proposed opaque pixel: none -> snap (if available) -> erase -> none
        const hasSnapTarget = getMajorityNeighborColor(previewBaseGrid, x, y) > 0;
        if (!curOverride) {
          next[key] = hasSnapTarget ? 'snap' : 'erase';
        } else if (curOverride === 'snap') {
          next[key] = 'erase';
        } else {
          delete next[key];
        }
        return next;
      });
    },
    [polishPreview, previewBaseGrid]
  );

  const cancelPolishPreview = useCallback(() => {
    setPolishPreview(null);
    setPreviewBaseGrid(null);
    setPixelOverrides({});
  }, []);

  // Compute unified preview items & summary counts for Canvas and Panel
  const { effectivePreviewItems, previewCounts } = useMemo(() => {
    const items: EffectivePreviewItem[] = [];
    const counts = { snap: 0, erase: 0, outline: 0, reject: 0, overrides: 0 };
    if (!polishPreview || !previewBaseGrid) {
      return { effectivePreviewItems: items, previewCounts: counts };
    }

    const handledKeys = new Set<string>();

    // 1. AI-proposed pixels (possibly overridden)
    for (const ch of polishPreview.changes) {
      const key = `${ch.x},${ch.y}`;
      handledKeys.add(key);
      const ov: PreviewOverrideAction | undefined = pixelOverrides[key];
      const action: EffectivePreviewItem['action'] = ov ?? ch.action;
      let toColor = ch.to_color;
      if (action === 'erase') toColor = 0;
      else if (action === 'snap') {
        toColor = ch.action === 'snap' ? ch.to_color : getMajorityNeighborColor(previewBaseGrid, ch.x, ch.y);
      } else if (action === 'reject') {
        toColor = ch.from_color;
      }

      if (ov) counts.overrides++;
      switch (action) {
        case 'snap':
          counts.snap++;
          break;
        case 'erase':
          counts.erase++;
          break;
        case 'outline':
          counts.outline++;
          break;
        case 'reject':
          counts.reject++;
          break;
      }

      items.push({ x: ch.x, y: ch.y, action, to_color: toColor, isManual: Boolean(ov) });
    }

    // 2. User-added pixels outside AI proposals
    for (const [key, ov] of Object.entries(pixelOverrides)) {
      if (handledKeys.has(key) || ov === 'reject') continue;
      const [xs, ys] = key.split(',');
      const x = Number(xs);
      const y = Number(ys);
      if (y < 0 || y >= previewBaseGrid.length || x < 0 || x >= (previewBaseGrid[0]?.length || 0)) {
        continue;
      }
      counts.overrides++;
      if (ov === 'erase') {
        counts.erase++;
        items.push({ x, y, action: 'erase', to_color: 0, isManual: true });
      } else if (ov === 'snap') {
        const maj = getMajorityNeighborColor(previewBaseGrid, x, y);
        if (maj > 0) {
          counts.snap++;
          items.push({ x, y, action: 'snap', to_color: maj, isManual: true });
        }
      }
    }

    return { effectivePreviewItems: items, previewCounts: counts };
  }, [polishPreview, previewBaseGrid, pixelOverrides]);

  const commitPolishPreview = useCallback(
    async (
      currentPalette: PaletteColor[],
      spriteName: string,
      onApplyGrid: (nextGrid: number[][]) => void,
      retrain = false
    ) => {
      if (!polishPreview || !previewBaseGrid) return;

      const finalGrid = cloneGrid(previewBaseGrid);
      const rejectedPixels: { x: number; y: number; action: string }[] = [];
      const addedErasePixels: { x: number; y: number; action: string }[] = [];
      const addedSnapPixels: { x: number; y: number; action: string }[] = [];
      let erased = 0;
      let snapped = 0;
      let outlined = 0;

      for (const item of effectivePreviewItems) {
        if (item.action === 'reject') {
          rejectedPixels.push({ x: item.x, y: item.y, action: 'reject' });
        } else if (item.action === 'erase') {
          finalGrid[item.y][item.x] = 0;
          erased++;
          if (item.isManual) {
            addedErasePixels.push({ x: item.x, y: item.y, action: 'manual_erase' });
          }
        } else if (item.action === 'snap') {
          if (item.to_color > 0) {
            finalGrid[item.y][item.x] = item.to_color;
            snapped++;
            if (item.isManual) {
              addedSnapPixels.push({ x: item.x, y: item.y, action: 'manual_snap' });
            }
          }
        } else if (item.action === 'outline') {
          finalGrid[item.y][item.x] = item.to_color;
          outlined++;
        }
      }

      const appliedCount = erased + snapped + outlined;
      if (appliedCount > 0) {
        onApplyGrid(finalGrid);
      }

      setLastPolishResult({
        grid: finalGrid,
        erased_count: erased,
        snapped_count: snapped,
        outlined_count: outlined,
        total_changed: appliedCount,
        model_version: polishPreview.model_version,
      });

      setPolishPreview(null);
      setPreviewBaseGrid(null);
      setPixelOverrides({});

      const hasFeedback =
        rejectedPixels.length > 0 || addedErasePixels.length > 0 || addedSnapPixels.length > 0;

      if (hasFeedback) {
        setIsTrainingMl(retrain);
        try {
          const fb = await submitMlFeedback({
            grid: previewBaseGrid,
            rejected_pixels: rejectedPixels,
            added_erase_pixels: addedErasePixels,
            added_snap_pixels: addedSnapPixels,
            after_grid: appliedCount > 0 ? finalGrid : undefined,
            palette: currentPalette,
            sprite_name: spriteName,
            retrain,
          });
          setMlStatus(fb.ml_status);
          const fbSummary = `補正+${fb.recorded_added_snap || 0} / 削除+${fb.recorded_added_erase || 0} / 却下${fb.recorded_rejected}`;
          setBannerNotice(
            retrain
              ? `${appliedCount}px適用・[${fbSummary}] を学習し、モデル v${fb.ml_status.model_version} へ即時進化させました！`
              : `${appliedCount}px適用・[${fbSummary}] を Active Learning 履歴へ記憶しました！`
          );
        } catch (err: any) {
          console.warn('Active learning feedback error:', err);
        } finally {
          setIsTrainingMl(false);
        }
      } else {
        setBannerNotice(`${appliedCount}px の仕上げを適用しました！`);
      }
    },
    [polishPreview, previewBaseGrid, effectivePreviewItems, setBannerNotice]
  );

  const recordSavedEditPair = useCallback(
    async (
      afterGrid: number[][],
      currentPalette: PaletteColor[],
      spriteSize: number,
      spriteName: string
    ) => {
      if (beforeEditSnapshot && beforeEditSnapshot.size === spriteSize) {
        try {
          const rec = await recordMlEditPair(
            beforeEditSnapshot.grid,
            afterGrid,
            currentPalette,
            spriteName
          );
          if (rec.recorded) {
            setBannerNotice(
              `手直し差分（${rec.diff_pixels}px）を自己学習データセットへ自動登録しました！（計 ${rec.total_pairs} ペア）`
            );
          }
          captureBeforeSnapshot(afterGrid, currentPalette, spriteSize, false);
          refreshMlStatus();
        } catch {
          // Non-blocking ML telemetry failure
        }
      } else {
        refreshMlStatus();
      }
    },
    [beforeEditSnapshot, captureBeforeSnapshot, refreshMlStatus, setBannerNotice]
  );

  const handleGenerateIdleAnimation = useCallback(
    async (
      currentGrid: number[][],
      style: 'breathe' | 'bounce',
      onApplyFrames: (frames: number[][][]) => void
    ) => {
      setIsPolishingMl(true);
      setBannerNotice(null);
      try {
        const res = await generateIdleAnimation(currentGrid, style);
        onApplyFrames(res.frames);
        setBannerNotice(
          `1枚絵から4フレームの「${style === 'breathe' ? '呼吸' : '浮遊'}」アイドルアニメーションを自動生成しました！`
        );
      } catch (err: any) {
        alert(`アニメ生成に失敗しました: ${err?.message || err}`);
      } finally {
        setIsPolishingMl(false);
      }
    },
    [setBannerNotice]
  );

  const handleAutoShade = useCallback(
    async (
      currentGrid: number[][],
      currentPalette: PaletteColor[],
      lightDir: 'top-left' | 'top' | 'top-right' | 'left' | 'right',
      onApplyGrid: (nextGrid: number[][]) => void
    ) => {
      setIsPolishingMl(true);
      setBannerNotice(null);
      try {
        const res = await applyAutoShading(currentGrid, currentPalette, lightDir, 0.65);
        if (res.total_changed > 0) {
          onApplyGrid(res.grid);
          setBannerNotice(
            `自動シェーディング完了（光源:${lightDir} / 光:+${res.highlighted_count}px 影:+${res.shaded_count}px）。Ctrl+Z で戻せます。`
          );
        } else {
          setBannerNotice('現在のパレット内で適用可能な明暗差が見つかりませんでした。');
        }
      } catch (err: any) {
        alert(`自動シェーディングに失敗しました: ${err?.message || err}`);
      } finally {
        setIsPolishingMl(false);
      }
    },
    [setBannerNotice]
  );

  return {
    mlStatus,
    isTrainingMl,
    isPolishingMl,
    lastPolishResult,
    setLastPolishResult,
    beforeEditSnapshot,
    polishPreview,
    effectivePreviewItems,
    previewCounts,
    captureBeforeSnapshot,
    handleTrainMl,
    handleApplyMlPolish,
    handlePreviewMlPolish,
    cyclePreviewPixel,
    cancelPolishPreview,
    commitPolishPreview,
    handleGenerateIdleAnimation,
    handleAutoShade,
    recordSavedEditPair,
    refreshMlStatus,
  };
}
