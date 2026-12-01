import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Image as ImageIcon,
  Film,
  Volume2,
  Package,
  FileCode2,
  Copy,
  Check,
  User,
  Sparkles,
  Square,
  Circle,
  Grid
} from 'lucide-react';
import { SpriteData, SoundData, PaletteColor } from '../../types/pyxel';
import {
  downloadPng,
  downloadGif,
  downloadWav,
  downloadPyxres,
  downloadPythonRunner,
  downloadAvatarPng,
  fetchAvatarPngBlob
} from '../../services/api';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  sprite: SpriteData | null;
  sound: SoundData | null;
  palette?: PaletteColor[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  sprite,
  sound,
  palette = PYXEL_PALETTE,
}) => {
  const [exportName, setExportName] = useState<string>('pixel_art');
  const [avatarTargetPx, setAvatarTargetPx] = useState<'native' | 128 | 256 | 512 | 1024>(512);
  const [avatarBgMode, setAvatarBgMode] = useState<'transparent' | 'solid'>('transparent');
  const [avatarBgColor, setAvatarBgColor] = useState<string>('#0f172a');
  const [avatarFrame, setAvatarFrame] = useState<number>(0);
  const [previewShape, setPreviewShape] = useState<'circle' | 'square'>('circle');
  const [copiedImg, setCopiedImg] = useState<boolean>(false);

  const [gifScale, setGifScale] = useState<number>(4);
  const [gifFps, setGifFps] = useState<number>(8);
  const [gifTransparent, setGifTransparent] = useState<boolean>(true);

  const [pngScale, setPngScale] = useState<number>(4);
  const [pngTransparent, setPngTransparent] = useState<boolean>(true);

  const [isExporting, setIsExporting] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && sprite) {
      setExportName(sprite.name || 'pixel_art');
      setAvatarFrame(0);
    }
  }, [isOpen, sprite?.name]);

  if (!isOpen) return null;

  const activePalette = palette && palette.length > 0 ? palette : PYXEL_PALETTE;
  const spriteSize = sprite?.size || sprite?.width || 16;
  const computedAvatarScale =
    avatarTargetPx === 'native'
      ? 1
      : Math.max(1, Math.min(64, Math.round(avatarTargetPx / spriteSize)));
  const finalAvatarPx = spriteSize * computedAvatarScale;

  const spriteWithExportMeta: SpriteData | null = sprite
    ? { ...sprite, name: exportName.trim() || sprite.name || 'pixel_art', palette: activePalette }
    : null;

  const handleDownloadAvatar = async () => {
    if (!spriteWithExportMeta) return;
    setIsExporting('avatar');
    try {
      await downloadAvatarPng(
        spriteWithExportMeta,
        computedAvatarScale,
        avatarBgMode === 'transparent',
        avatarFrame,
        avatarBgMode === 'transparent' ? undefined : avatarBgColor
      );
    } catch (err) {
      console.error(err);
      alert('PNGのダウンロードに失敗しました。');
    } finally {
      setIsExporting(null);
    }
  };

  const handleCopyImageToClipboard = async () => {
    if (!spriteWithExportMeta) return;
    setIsExporting('copy');
    try {
      const blob = await fetchAvatarPngBlob(
        spriteWithExportMeta,
        computedAvatarScale,
        avatarBgMode === 'transparent',
        avatarFrame,
        avatarBgMode === 'transparent' ? undefined : avatarBgColor
      );
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImg(true);
        setTimeout(() => setCopiedImg(false), 2200);
      } else {
        alert('このブラウザ環境ではクリップボード画像コピーが非対応です。PNGダウンロードをご利用ください。');
      }
    } catch (err) {
      console.error(err);
      alert('クリップボードへのコピーに失敗しました。PNGダウンロードをご利用ください。');
    } finally {
      setIsExporting(null);
    }
  };

  const renderAvatarSvg = () => {
    if (!sprite || !sprite.frames || !sprite.frames[avatarFrame]) return null;
    const frame = sprite.frames[avatarFrame];
    const size = sprite.size || sprite.width || 16;
    return (
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full"
        style={{ imageRendering: 'pixelated' }}
      >
        {frame.map((row, y) =>
          row.map((col, x) => {
            if (col === 0 && avatarBgMode === 'transparent') return null;
            const hex = col === 0 ? avatarBgColor : (activePalette[col]?.hex || '#000000');
            return <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={hex} />;
          })
        )}
      </svg>
    );
  };

  const handleDownloadPng = async () => {
    if (!spriteWithExportMeta) return;
    setIsExporting('png');
    try {
      await downloadPng(spriteWithExportMeta, pngScale, pngTransparent);
    } catch (err) {
      console.error(err);
      alert('スプライトシートPNGの書き出しに失敗しました。');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadGif = async () => {
    if (!spriteWithExportMeta) return;
    setIsExporting('gif');
    try {
      await downloadGif(
        spriteWithExportMeta,
        gifScale,
        gifFps,
        gifTransparent,
        gifTransparent ? undefined : avatarBgColor
      );
    } catch (err) {
      console.error(err);
      alert('アニメーションGIFの書き出しに失敗しました。');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadWav = async () => {
    if (!sound) return;
    setIsExporting('wav');
    try {
      await downloadWav(sound);
    } catch (err) {
      console.error(err);
      alert('WAV書き出しに失敗しました。');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPyxres = async () => {
    setIsExporting('pyxres');
    try {
      await downloadPyxres(spriteWithExportMeta, sound);
    } catch (err) {
      console.error(err);
      alert('.pyxres の書き出しに失敗しました。');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPython = async () => {
    setIsExporting('python');
    try {
      await downloadPythonRunner(spriteWithExportMeta, sound);
    } catch (err) {
      console.error(err);
      alert('Pythonスクリプトの書き出しに失敗しました。');
    } finally {
      setIsExporting(null);
    }
  };

  const isCustomRgb = activePalette.length > 16 || activePalette.some((c, i) => PYXEL_PALETTE[i]?.hex !== c.hex);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-800 bg-slate-950">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-pixel text-sm text-rose-400">EXPORT PIXEL ASSETS</h2>
              <p className="text-xs text-slate-400">SNSアイコン・Discordスタンプ・GIFアニメ・Pyxelゲーム形式へ高画質書き出し</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Editable Filename */}
            <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1">
              <span className="text-[10px] font-mono text-slate-400">保存名:</span>
              <input
                type="text"
                value={exportName}
                onChange={(e) => setExportName(e.target.value)}
                className="bg-transparent text-xs font-mono text-white w-36 focus:outline-none"
                placeholder="pixel_art"
              />
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Single PNG / SNS Avatar & Discord Stamp */}
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/40 border-2 border-emerald-500/50 rounded-xl p-5 shadow-xl md:col-span-2 flex flex-col sm:flex-row items-center gap-6 justify-between">
              <div className="flex-1 space-y-3 w-full">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-pixel text-xs text-emerald-400 flex items-center gap-2">
                    <User className="w-4 h-4 text-emerald-400" />
                    1枚絵 PNG / SNSアイコン・Discordスタンプ
                  </span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-mono px-2 py-0.5 rounded border border-emerald-500/40 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    ニアレストネイバー（ぼやけ無し）
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  X / GitHubアイコン・Discord絵文字/スタンプ・単体ドット絵の保存に最適。現在のカスタムRGBパレットを100%そのまま出力します。
                </p>

                {/* Settings Bar */}
                <div className="space-y-2.5 bg-slate-950/80 p-3 rounded-lg border border-slate-800">
                  {/* Resolution Selector */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">サイズ:</span>
                    {([
                      { id: 'native' as const, label: `原寸(${spriteSize}px)` },
                      { id: 128 as const, label: '128px (Discord)' },
                      { id: 256 as const, label: '256px' },
                      { id: 512 as const, label: '512px (推奨)' },
                      { id: 1024 as const, label: '1024px' },
                    ]).map((s) => (
                      <button
                        key={String(s.id)}
                        type="button"
                        onClick={() => setAvatarTargetPx(s.id)}
                        className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
                          avatarTargetPx === s.id
                            ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                            : 'text-slate-400 hover:text-white bg-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {/* Background & Frame Selector */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[11px] text-slate-400 font-mono mr-1">背景:</span>
                      <button
                        type="button"
                        onClick={() => setAvatarBgMode('transparent')}
                        className={`px-2 py-1 text-[11px] rounded transition-colors ${
                          avatarBgMode === 'transparent'
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'text-slate-400 hover:text-white bg-slate-900'
                        }`}
                      >
                        透過
                      </button>
                      {[
                        { hex: '#ffffff', label: '白' },
                        { hex: '#000000', label: '黒' },
                        { hex: '#0f172a', label: 'Dark' },
                        { hex: '#1d2b53', label: 'Navy' },
                      ].map((bg) => (
                        <button
                          key={bg.hex}
                          type="button"
                          onClick={() => {
                            setAvatarBgMode('solid');
                            setAvatarBgColor(bg.hex);
                          }}
                          className={`px-2 py-1 text-[11px] rounded transition-colors ${
                            avatarBgMode === 'solid' && avatarBgColor.toLowerCase() === bg.hex
                              ? 'bg-emerald-500 text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-white bg-slate-900'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                      {/* Custom RGB BG Color Picker */}
                      <label
                        className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer border ${
                          avatarBgMode === 'solid'
                            ? 'border-emerald-500/60 bg-slate-900 text-emerald-300'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                        title="好きな背景色をRGBで指定"
                      >
                        <span
                          className="w-3 h-3 rounded-sm border border-slate-500"
                          style={{ backgroundColor: avatarBgColor }}
                        />
                        <span>RGB</span>
                        <input
                          type="color"
                          value={avatarBgColor}
                          onChange={(e) => {
                            setAvatarBgMode('solid');
                            setAvatarBgColor(e.target.value);
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {/* Frame Selector (1-indexed F1..F4) */}
                    {sprite && sprite.frames && sprite.frames.length > 1 && (
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-slate-400 font-mono mr-1">フレーム:</span>
                        {sprite.frames.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setAvatarFrame(idx)}
                            className={`px-2 py-0.5 text-xs font-mono rounded ${
                              avatarFrame === idx
                                ? 'bg-emerald-400 text-slate-950 font-bold'
                                : 'text-slate-400 hover:text-white bg-slate-900'
                            }`}
                          >
                            F{idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleDownloadAvatar}
                    disabled={!sprite || isExporting !== null}
                    className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs rounded-lg shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    <Download className="w-4 h-4" />
                    <span>PNGダウンロード ({finalAvatarPx}×{finalAvatarPx})</span>
                  </button>

                  <button
                    onClick={handleCopyImageToClipboard}
                    disabled={!sprite || isExporting !== null}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 disabled:opacity-40 ${
                      copiedImg
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                    title="PNG画像をクリップボードへコピー（XやDiscordへそのままCtrl+Vで貼り付け可能）"
                  >
                    {copiedImg ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedImg ? 'コピーしました！' : '画像をコピー (Ctrl+V用)'}</span>
                  </button>
                </div>
              </div>

              {/* Circle / Square Toggleable Preview */}
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPreviewShape('circle')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                      previewShape === 'circle' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Circle className="w-3 h-3" />
                    <span>丸枠</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewShape('square')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                      previewShape === 'square' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Square className="w-3 h-3" />
                    <span>四角</span>
                  </button>
                </div>
                <div
                  className={`w-28 h-28 ${
                    previewShape === 'circle' ? 'rounded-full' : 'rounded-xl'
                  } border-2 border-emerald-400/80 shadow-2xl overflow-hidden flex items-center justify-center p-2 relative`}
                  style={{
                    backgroundColor: avatarBgMode === 'transparent' ? '#0f172a' : avatarBgColor,
                    backgroundImage:
                      avatarBgMode === 'transparent'
                        ? 'radial-gradient(#334155 1px, transparent 1px)'
                        : undefined,
                    backgroundSize: '8px 8px',
                  }}
                >
                  {renderAvatarSvg()}
                </div>
                <span className="text-[10px] text-emerald-400 font-mono">
                  {previewShape === 'circle' ? 'SNS / GitHub 丸枠' : 'Discord / 単体四角'}
                </span>
              </div>
            </div>

            {/* 2. Animated GIF Loop (True Transparency + Real FPS) */}
            <div className="bg-slate-950 border border-purple-500/30 rounded-xl p-5 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-xs text-slate-200 flex items-center gap-2">
                    <Film className="w-4 h-4 text-purple-400" />
                    アニメーション GIF (透過・FPS対応)
                  </span>
                  <span className="text-[10px] bg-purple-500/15 text-purple-300 font-mono px-2 py-0.5 rounded border border-purple-500/30">
                    {spriteSize * gifScale}px
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-3">
                  Discord動くスタンプ・X投稿・GitHub README用のループGIF。指定したFPSと背景透過を正確に反映します。
                </p>

                <div className="space-y-2 mb-4 bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400 font-mono mr-1">倍率:</span>
                      {[2, 4, 8].map((s) => (
                        <button
                          key={s}
                          onClick={() => setGifScale(s)}
                          className={`px-2 py-0.5 text-xs font-mono rounded ${
                            gifScale === s ? 'bg-purple-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400 font-mono mr-1">FPS:</span>
                      {[4, 8, 12, 16].map((f) => (
                        <button
                          key={f}
                          onClick={() => setGifFps(f)}
                          className={`px-1.5 py-0.5 text-xs font-mono rounded ${
                            gifFps === f ? 'bg-purple-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none pt-1 border-t border-slate-800">
                    <input
                      type="checkbox"
                      checked={gifTransparent}
                      onChange={(e) => setGifTransparent(e.target.checked)}
                      className="accent-purple-500 rounded"
                    />
                    <span>背景透過 GIF として書き出す（透過部分を残像なしで処理）</span>
                  </label>
                </div>
              </div>
              <button
                onClick={handleDownloadGif}
                disabled={!sprite || isExporting !== null}
                className="w-full py-2.5 bg-purple-600/25 hover:bg-purple-600/40 text-purple-200 font-semibold text-xs rounded-lg border border-purple-500/40 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                <span>アニメーション GIF ダウンロード ({gifFps} FPS)</span>
              </button>
            </div>

            {/* 3. PNG Spritesheet (All 4 Frames) */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-xs text-slate-200 flex items-center gap-2">
                    <Grid className="w-4 h-4 text-emerald-400" />
                    PNG スプライトシート (全4フレーム横並び)
                  </span>
                  <span className="text-[10px] bg-slate-800 text-slate-300 font-mono px-2 py-0.5 rounded">
                    {spriteSize * (sprite?.frames?.length || 4) * pngScale}×{spriteSize * pngScale}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-3">
                  Unity / Godot / RPGツクール / Webゲーム等にそのまま読み込める横並びスプライトシート。
                </p>

                <div className="flex items-center justify-between gap-2 mb-4 bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">倍率:</span>
                    {[1, 2, 4, 8].map((s) => (
                      <button
                        key={s}
                        onClick={() => setPngScale(s)}
                        className={`px-2 py-0.5 text-xs font-mono rounded ${
                          pngScale === s ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={pngTransparent}
                      onChange={(e) => setPngTransparent(e.target.checked)}
                      className="accent-emerald-500 rounded"
                    />
                    <span>背景透過</span>
                  </label>
                </div>
              </div>
              <button
                onClick={handleDownloadPng}
                disabled={!sprite || isExporting !== null}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-xs rounded-lg border border-slate-700 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                <span>スプライトシート PNG ダウンロード</span>
              </button>
            </div>

            {/* 4. Pyxel Native Package (.pyxres) */}
            <div className="bg-gradient-to-br from-slate-950 to-slate-900 border border-rose-500/30 rounded-xl p-4 shadow-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-xs text-rose-400 flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Pyxel公式リソース (.pyxres)
                  </span>
                  <span className="text-[10px] bg-rose-500/15 text-rose-300 font-mono px-1.5 py-0.5 rounded border border-rose-500/30">
                    Pyxel開発用
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                  <code className="text-rose-300">pyxel.load("assets.pyxres")</code> で即読込可能。
                  {isCustomRgb && '（※カスタムRGB色は最も近いPyxel 16色へ自動変換されます）'}
                </p>
              </div>
              <button
                onClick={handleDownloadPyxres}
                disabled={isExporting !== null}
                className="w-full py-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>assets.pyxres ダウンロード</span>
              </button>
            </div>

            {/* 5. Standalone Python Script (main.py) & WAV */}
            <div className="bg-gradient-to-br from-slate-950 to-slate-900 border border-amber-500/30 rounded-xl p-4 shadow-lg flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-xs text-amber-400 flex items-center gap-2">
                    <FileCode2 className="w-4 h-4" />
                    ゲームサンプル (.py) ＆ 効果音 (.wav)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  即動かせるPyxel Pythonスクリプト、または16-bit 44.1kHz非圧縮WAV音声を書き出します。
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleDownloadPython}
                  disabled={isExporting !== null}
                  className="py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>main.py</span>
                </button>
                <button
                  onClick={handleDownloadWav}
                  disabled={!sound || isExporting !== null}
                  className="py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/40 font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>WAV 音声</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
            {isCustomRgb
              ? `カスタムRGBパレット (${activePalette.length - 1}色) でPNG/GIFを高忠実出力`
              : 'Pyxel 16色パレット完全準拠で書き出し'}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-800"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
