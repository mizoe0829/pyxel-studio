import React, { useState } from 'react';
import {
  Brain,
  Sparkles,
  RefreshCw,
  BookmarkCheck,
  Dices,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  SquareDashed,
  CheckCircle2,
  Cpu,
  Sliders,
  Wand2
} from 'lucide-react';
import { SpriteArchetype, SpriteTheme, SpriteGenerateRequest } from '../../types/pyxel';
import { MlStatus, MlPolishResult, MlPolishPreviewResult } from '../../services/api';

interface MlStudioPanelProps {
  mlStatus: MlStatus | null;
  isTraining: boolean;
  isPolishing: boolean;
  hasBeforeSnapshot: boolean;
  lastPolishResult: MlPolishResult | null;
  polishPreview: MlPolishPreviewResult | null;
  previewCounts: { snap: number; erase: number; outline: number; reject: number; overrides: number };
  onTrainModel: () => void;
  onApplyPolish: (opts: {
    confidence: number;
    enable_erase: boolean;
    enable_snap: boolean;
    enable_outline: boolean;
  }) => void;
  onPreviewPolish: (opts: {
    confidence: number;
    enable_erase: boolean;
    enable_snap: boolean;
    enable_outline: boolean;
  }) => void;
  onCommitPreview: (retrain: boolean) => void;
  onCancelPreview: () => void;
  onCaptureBeforeSnapshot: () => void;
  onShiftCanvas: (dx: number, dy: number) => void;
  onFlipCanvas: (axis: 'h' | 'v') => void;
  onRotateCanvas90: (dir: 'cw' | 'ccw') => void;
  onAutoOutline: () => void;
  onGenerateIdleAnim: (style: 'breathe' | 'bounce') => void;
  onAutoShade: (lightDir: 'top-left' | 'top' | 'top-right' | 'left' | 'right') => void;
  onGenerateTemplate: (req: SpriteGenerateRequest) => void;
  isGeneratingTemplate: boolean;
}

const ARCHETYPES: { id: SpriteArchetype; label: string; icon: string }[] = [
  { id: 'character', label: 'Character', icon: '🧙‍♂️' },
  { id: 'monster', label: 'Monster', icon: '👾' },
  { id: 'item', label: 'Item', icon: '🗡️' },
  { id: 'tile', label: 'Tile', icon: '🧱' },
];

const THEMES: { id: SpriteTheme; label: string; color: string }[] = [
  { id: 'classic', label: 'Classic', color: 'from-amber-400 to-rose-400' },
  { id: 'fire', label: 'Fire', color: 'from-red-500 to-orange-400' },
  { id: 'ice', label: 'Ice', color: 'from-cyan-400 to-blue-500' },
  { id: 'dungeon', label: 'Dungeon', color: 'from-purple-500 to-slate-700' },
  { id: 'forest', label: 'Forest', color: 'from-emerald-400 to-lime-500' },
  { id: 'cyber', label: 'Cyber', color: 'from-pink-500 to-cyan-400' },
];

export const MlStudioPanel: React.FC<MlStudioPanelProps> = ({
  mlStatus,
  isTraining,
  isPolishing,
  hasBeforeSnapshot,
  lastPolishResult,
  polishPreview,
  previewCounts,
  onTrainModel,
  onApplyPolish,
  onPreviewPolish,
  onCommitPreview,
  onCancelPreview,
  onCaptureBeforeSnapshot,
  onShiftCanvas,
  onFlipCanvas,
  onRotateCanvas90,
  onAutoOutline,
  onGenerateIdleAnim,
  onAutoShade,
  onGenerateTemplate,
  isGeneratingTemplate,
}) => {
  const [panelTab, setPanelTab] = useState<'ml' | 'template'>('ml');

  // Auto-Polish inference controls
  const [confidence, setConfidence] = useState<number>(0.72);
  const [enableErase, setEnableErase] = useState<boolean>(true);
  const [enableSnap, setEnableSnap] = useState<boolean>(true);
  const [enableOutline, setEnableOutline] = useState<boolean>(false);
  const [lightDir, setLightDir] = useState<'top-left' | 'top' | 'top-right' | 'left' | 'right'>('top-left');

  // Offline template generator state
  const [archetype, setArchetype] = useState<SpriteArchetype>('character');
  const [theme, setTheme] = useState<SpriteTheme>('classic');
  const [tplSize, setTplSize] = useState<8 | 16 | 32>(16);

  const handleTemplateGenerate = () => {
    onGenerateTemplate({
      archetype,
      theme,
      size: tplSize,
      seed: Math.floor(Math.random() * 1000000),
      model_mode: 'offline',
      symmetry: archetype !== 'item',
      density: 0.65,
      generate_animation: true,
    });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl space-y-4">
      {/* Header & Sub-tab Switcher */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-pixel text-[11px] text-cyan-400 flex items-center gap-1.5">
          <Brain className="w-4 h-4 text-cyan-400" />
          SELF-LEARNING ML
        </h3>
        <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => setPanelTab('ml')}
            className={`px-2 py-1 rounded text-[10px] font-semibold transition-all ${
              panelTab === 'ml'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            🧠 自己学習
          </button>
          <button
            type="button"
            onClick={() => setPanelTab('template')}
            className={`px-2 py-1 rounded text-[10px] font-semibold transition-all ${
              panelTab === 'template'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            ⚡ ベース生成
          </button>
        </div>
      </div>

      {panelTab === 'ml' ? (
        <div className="space-y-3.5">
          {/* 1. Local ML Model Metrics Dashboard */}
          <div className="bg-slate-950/90 border border-cyan-500/30 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                Python ローカルモデル
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  mlStatus?.trained
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                }`}
              >
                {mlStatus?.trained ? `v${mlStatus.model_version} 学習済み` : '未学習 (自動学習可)'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                <div className="text-[9px] text-slate-500 font-mono">検証精度</div>
                <div className="text-xs font-bold font-mono text-emerald-300 mt-0.5">
                  {mlStatus?.validation_accuracy != null ? `${mlStatus.validation_accuracy}%` : '--'}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                <div className="text-[9px] text-slate-500 font-mono">手直しペア</div>
                <div className="text-xs font-bold font-mono text-cyan-300 mt-0.5">
                  {mlStatus?.user_pairs_count ?? 0} 件
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                <div className="text-[9px] text-slate-500 font-mono">保管庫学習</div>
                <div className="text-xs font-bold font-mono text-amber-300 mt-0.5">
                  {mlStatus?.library_sprites_count ?? 0} 体
                </div>
              </div>
            </div>

            {mlStatus?.trained && (
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-0.5">
                <span>パッチ数: {(mlStatus.total_patches || 0).toLocaleString()}</span>
                <span>学習時間: {mlStatus.train_duration_ms}ms</span>
              </div>
            )}

            {/* Train & Capture Before Buttons */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={onTrainModel}
                disabled={isTraining}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 rounded-lg text-[11px] font-semibold transition-all disabled:opacity-50"
                title="保管庫データとあなたの手直し履歴からscikit-learnモデルを再学習します"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTraining ? 'animate-spin' : ''}`} />
                <span>{isTraining ? '学習中...' : '再学習 (Train)'}</span>
              </button>
              <button
                type="button"
                onClick={onCaptureBeforeSnapshot}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-all ${
                  hasBeforeSnapshot
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
                title="今の状態を『手直し前(Before)』として記憶します。修正後に保管庫へ保存すると差分を自動学習します"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{hasBeforeSnapshot ? 'Before記録中' : 'Before記憶'}</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-500 leading-snug">
              ※ 画像読込→手直し→保存するだけで、あなたのクセが自動で学習データに蓄積されます。
            </p>
          </div>

          {/* 2. Auto-Polish Inference Controls */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-rose-400" />
                Auto-Polish 自動仕上げ
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                慎重度 {Math.round(confidence * 100)}%
              </span>
            </div>

            <div>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.05}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="w-full accent-cyan-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[9px] font-mono text-slate-500 mt-0.5">
                <span>積極的 (50%)</span>
                <span>バランス (72%)</span>
                <span>慎重 (95%)</span>
              </div>
            </div>

            <div className="space-y-1.5 pt-0.5">
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableErase}
                  onChange={(e) => setEnableErase(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                <span>孤立ゴミ・背景残骸を消去 (ERASE)</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableSnap}
                  onChange={(e) => setEnableSnap(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                <span>にじみ・ジャギ中間色を周囲色へ整える (SNAP)</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableOutline}
                  onChange={(e) => setEnableOutline(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                <span>外縁の欠けた輪郭を補完する (OUTLINE)</span>
              </label>
            </div>

            {polishPreview ? (
              <div className="p-2.5 bg-cyan-950/60 border border-cyan-500/40 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-[11px] flex-wrap gap-1">
                  <span className="font-bold text-cyan-300">🔍 プレビュー確認中</span>
                  <span className="font-mono text-slate-300 text-[10px]">
                    補正 {previewCounts.snap} / 削除 {previewCounts.erase} / 却下 {previewCounts.reject}
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 leading-relaxed">
                  ドットをクリックごとに <span className="text-amber-300 font-semibold">補正(黄)</span> → <span className="text-rose-400 font-semibold">削除(赤×)</span> → <span className="text-slate-400 font-semibold">却下(灰)</span> を切替できます。
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCommitPreview(previewCounts.overrides > 0)}
                    disabled={isTraining}
                    className="flex-1 py-2 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] rounded-lg shadow transition-all disabled:opacity-50"
                  >
                    {previewCounts.overrides > 0 ? '✅ 適用＆フィードバック再学習' : '✅ この内容で適用'}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelPreview}
                    className="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] rounded-lg border border-slate-700 transition-colors"
                  >
                    中止
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onPreviewPolish({
                      confidence,
                      enable_erase: enableErase,
                      enable_snap: enableSnap,
                      enable_outline: enableOutline,
                    })
                  }
                  disabled={isPolishing || isTraining}
                  className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 font-bold text-[11px] rounded-xl transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                  title="適用前に変更箇所をキャンバス上で確認・個別却下できます"
                >
                  <span>🔍 プレビュー</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyPolish({
                      confidence,
                      enable_erase: enableErase,
                      enable_snap: enableSnap,
                      enable_outline: enableOutline,
                    })
                  }
                  disabled={isPolishing || isTraining}
                  className="py-2.5 px-3 bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-500 hover:from-cyan-400 hover:via-blue-400 hover:to-purple-400 text-white font-bold text-[11px] rounded-xl shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isPolishing ? 'animate-spin' : ''}`} />
                  <span>{isPolishing ? '推論中...' : '✨ 即仕上げ'}</span>
                </button>
              </div>
            )}

            {lastPolishResult && (
              <div className="px-2.5 py-1.5 bg-emerald-950/50 border border-emerald-500/30 rounded-lg text-[10px] font-mono text-emerald-300 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {lastPolishResult.total_changed > 0
                    ? `計 ${lastPolishResult.total_changed}px 補正 (消:${lastPolishResult.erased_count} 整:${lastPolishResult.snapped_count} 枠:${lastPolishResult.outlined_count})`
                    : '補正不要（綺麗な状態です！）'}
                </span>
              </div>
            )}
          </div>

          {/* 3. Precision Transform & Outline Mini-Tools */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2">
            <span className="text-[11px] font-semibold text-slate-400 block">
              🛠️ キャンバス微調整ツール
            </span>
            <div className="flex items-center justify-between gap-1.5">
              {/* 1px Shift Controls */}
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => onShiftCanvas(-1, 0)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
                  title="左へ1px移動"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onShiftCanvas(0, -1)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
                  title="上へ1px移動"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onShiftCanvas(0, 1)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
                  title="下へ1px移動"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onShiftCanvas(1, 0)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
                  title="右へ1px移動"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Flip H / Flip V (lucide-react v1.83 names reflect axis orientation: Vertical axis = Left/Right flip) */}
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => onFlipCanvas('h')}
                  className="p-1.5 text-slate-300 hover:text-cyan-300 hover:bg-slate-800 rounded"
                  title="左右反転"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onFlipCanvas('v')}
                  className="p-1.5 text-slate-300 hover:text-cyan-300 hover:bg-slate-800 rounded"
                  title="上下反転"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Lossless 90-degree Rotate CCW / CW */}
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => onRotateCanvas90('ccw')}
                  className="p-1.5 text-slate-300 hover:text-amber-300 hover:bg-slate-800 rounded"
                  title="左90°回転 (完全ロスレス)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotateCanvas90('cw')}
                  className="p-1.5 text-slate-300 hover:text-amber-300 hover:bg-slate-800 rounded"
                  title="右90°回転 (完全ロスレス)"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1-Click Manual Outline */}
              <button
                type="button"
                onClick={onAutoOutline}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-semibold transition-all"
                title="キャラの周囲に1pxの輪郭線（現在選択中の色）を自動で巻きます"
              >
                <SquareDashed className="w-3.5 h-3.5" />
                <span>枠線</span>
              </button>
            </div>
          </div>

          {/* 4. Generative Assist: Auto Idle Animation & Directional Shading */}
          <div className="bg-slate-950/60 border border-purple-500/25 rounded-xl p-3 space-y-2.5">
            <span className="text-[11px] font-semibold text-purple-300 block">
              ✨ 造形アシスト（1枚絵アニメ ＆ 自動陰影）
            </span>

            {/* Auto Idle Animation */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onGenerateIdleAnim('breathe')}
                disabled={isPolishing || isTraining}
                className="py-1.5 px-2 bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-500/30 rounded-lg text-[10px] font-semibold transition-all disabled:opacity-50"
                title="現在の1枚絵から、足元固定で上半身が呼吸する4フレーム待機アニメを自動生成"
              >
                🫁 呼吸アニメ生成
              </button>
              <button
                type="button"
                onClick={() => onGenerateIdleAnim('bounce')}
                disabled={isPolishing || isTraining}
                className="py-1.5 px-2 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border border-indigo-500/30 rounded-lg text-[10px] font-semibold transition-all disabled:opacity-50"
                title="現在の1枚絵から、上下に浮遊・弾む4フレームアニメを自動生成"
              >
                🫧 浮遊アニメ生成
              </button>
            </div>

            {/* Directional Auto-Shading */}
            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-800/80">
              <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
                {(
                  [
                    { id: 'top-left', label: '↖' },
                    { id: 'top', label: '↑' },
                    { id: 'top-right', label: '↗' },
                    { id: 'left', label: '←' },
                    { id: 'right', label: '→' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setLightDir(d.id)}
                    className={`w-6 h-6 rounded text-[11px] font-bold transition-colors ${
                      lightDir === d.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title={`光源方向: ${d.id}`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onAutoShade(lightDir)}
                disabled={isPolishing || isTraining}
                className="flex-1 py-1.5 px-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 rounded-lg text-[10px] font-bold transition-all disabled:opacity-50"
                title="指定した光源方向からエッジの法線を推定し、現在パレットの明暗色でハイライトと影を自動付与"
              >
                ☀️ 自動陰影
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Tab 2: Fast Offline Procedural Template Generator */
        <div className="space-y-3.5">
          <p className="text-[11px] text-slate-400">
            API不要・0.01秒でレトロRPGのベース素材を生成します（手描きや学習のベースに）。
          </p>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">種類 (Archetype)</label>
            <div className="grid grid-cols-2 gap-1.5">
              {ARCHETYPES.map((arch) => (
                <button
                  key={arch.id}
                  type="button"
                  onClick={() => setArchetype(arch.id)}
                  className={`flex items-center gap-1.5 p-2 rounded-lg text-xs border transition-all ${
                    archetype === arch.id
                      ? 'bg-rose-500/15 border-rose-500 text-white font-semibold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{arch.icon}</span>
                  <span>{arch.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">カラーテーマ</label>
            <div className="grid grid-cols-3 gap-1.5">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] border transition-all ${
                    theme === t.id
                      ? 'bg-slate-800 border-amber-400 text-white font-semibold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full bg-gradient-to-tr ${t.color}`} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">サイズ</label>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
              {([8, 16, 32] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTplSize(s)}
                  className={`py-1 rounded text-xs font-mono ${
                    tplSize === s ? 'bg-rose-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s}x{s}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleTemplateGenerate}
            disabled={isGeneratingTemplate}
            className="w-full py-2.5 px-4 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white font-bold text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {isGeneratingTemplate ? <Dices className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            <span>⚡ ベーステンプレート生成</span>
          </button>
        </div>
      )}
    </div>
  );
};
