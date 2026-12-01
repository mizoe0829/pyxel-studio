import React, { useState } from 'react';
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
  ExternalLink,
  User,
  Sparkles
} from 'lucide-react';
import { SpriteData, SoundData, PaletteColor } from '../../types/pyxel';
import {
  downloadPng,
  downloadGif,
  downloadWav,
  downloadPyxres,
  downloadPythonRunner,
  downloadAvatarPng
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
  const [pngScale, setPngScale] = useState<number>(4);
  const [pngTransparent, setPngTransparent] = useState<boolean>(true);
  const [gifScale, setGifScale] = useState<number>(4);
  const [gifFps, setGifFps] = useState<number>(8);
  const [avatarTargetPx, setAvatarTargetPx] = useState<256 | 512 | 1024>(512);
  const [avatarBg, setAvatarBg] = useState<'transparent' | '#0f172a' | '#1d2b53' | '#7e2553'>('transparent');
  const [avatarFrame, setAvatarFrame] = useState<number>(0);
  const [copiedPython, setCopiedPython] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  if (!isOpen) return null;

  const activePalette = palette && palette.length > 0 ? palette : PYXEL_PALETTE;
  const spriteSize = sprite?.size || sprite?.width || 16;
  const computedAvatarScale = Math.max(1, Math.min(64, Math.round(avatarTargetPx / spriteSize)));
  const spriteWithPalette: SpriteData | null = sprite ? { ...sprite, palette: activePalette } : null;

  const handleDownloadAvatar = async () => {
    if (!spriteWithPalette) return;
    setIsExporting('avatar');
    try {
      await downloadAvatarPng(
        spriteWithPalette,
        computedAvatarScale,
        avatarBg === 'transparent',
        avatarFrame,
        avatarBg === 'transparent' ? undefined : avatarBg
      );
    } catch (err) {
      console.error(err);
      alert('Failed to export Avatar PNG');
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
            if (col === 0 && avatarBg === 'transparent') return null;
            const hex = col === 0 ? avatarBg : (activePalette[col]?.hex || '#000000');
            return <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={hex} />;
          })
        )}
      </svg>
    );
  };

  const handleDownloadPng = async () => {
    if (!spriteWithPalette) return;
    setIsExporting('png');
    try {
      await downloadPng(spriteWithPalette, pngScale, pngTransparent);
    } catch (err) {
      console.error(err);
      alert('Failed to export PNG');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadGif = async () => {
    if (!spriteWithPalette) return;
    setIsExporting('gif');
    try {
      await downloadGif(spriteWithPalette, gifScale, gifFps);
    } catch (err) {
      console.error(err);
      alert('Failed to export GIF');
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
      alert('Failed to export WAV');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPyxres = async () => {
    setIsExporting('pyxres');
    try {
      await downloadPyxres(spriteWithPalette, sound);
    } catch (err) {
      console.error(err);
      alert('Failed to export .pyxres resource file');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPython = async () => {
    setIsExporting('python');
    try {
      await downloadPythonRunner(spriteWithPalette, sound);
    } catch (err) {
      console.error(err);
      alert('Failed to export Python runner');
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-pixel text-sm text-rose-400">EXPORT RETRO ASSETS</h2>
              <p className="text-xs text-slate-400">Choose your target format for Pyxel game integration</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body - Export Channels */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 0. High-Res GitHub & SNS Profile Avatar */}
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/40 border-2 border-emerald-500/50 rounded-xl p-5 shadow-xl md:col-span-2 flex flex-col sm:flex-row items-center gap-6 justify-between">
              <div className="flex-1 space-y-3 w-full">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-pixel text-xs text-emerald-400 flex items-center gap-2">
                    <User className="w-4 h-4 text-emerald-400" />
                    GITHUB & SNS PROFILE AVATAR
                  </span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-mono px-2 py-0.5 rounded border border-emerald-500/40 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Pixel-Perfect (No Blur)
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  GitHub、X (Twitter)、Discord、Slack のアイコン用高解像度PNG。アップロード時にぼやけないニアレストネイバー補間で出力します。
                </p>

                {/* Avatar Settings Bar */}
                <div className="flex flex-wrap items-center gap-3 bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
                  {/* Resolution Selector */}
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">Size:</span>
                    {([
                      { px: 256 as const, label: '256px' },
                      { px: 512 as const, label: '512px (推奨)' },
                      { px: 1024 as const, label: '1024px' }
                    ]).map((s) => (
                      <button
                        key={s.px}
                        type="button"
                        onClick={() => setAvatarTargetPx(s.px)}
                        className={`px-2 py-1 text-xs font-mono rounded transition-colors ${
                          avatarTargetPx === s.px
                            ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                            : 'text-slate-400 hover:text-white bg-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {/* Background Selector */}
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">BG:</span>
                    {[
                      { id: 'transparent', label: '透過' },
                      { id: '#0f172a', label: 'Dark' },
                      { id: '#1d2b53', label: 'Navy' },
                      { id: '#7e2553', label: 'Wine' }
                    ].map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setAvatarBg(bg.id as any)}
                        className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                          avatarBg === bg.id
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'text-slate-400 hover:text-white bg-slate-900'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>

                  {/* Frame Selector if animated */}
                  {sprite && sprite.frames && sprite.frames.length > 1 && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400 font-mono mr-1">Frame:</span>
                      {sprite.frames.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setAvatarFrame(idx)}
                          className={`px-2 py-0.5 text-xs font-mono rounded ${
                            avatarFrame === idx
                              ? 'bg-emerald-400 text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          F{idx}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={handleDownloadAvatar}
                  disabled={!sprite || isExporting !== null}
                  className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs rounded-lg shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Avatar PNG ({spriteSize * computedAvatarScale}x{spriteSize * computedAvatarScale})</span>
                </button>
              </div>

              {/* Circle Avatar Preview (As seen on GitHub / X / Discord) */}
              <div className="flex flex-col items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400 font-mono">Circle Preview</span>
                <div
                  className="w-28 h-28 rounded-full border-2 border-emerald-400/80 shadow-2xl overflow-hidden flex items-center justify-center p-3 relative"
                  style={{
                    backgroundColor: avatarBg === 'transparent' ? '#0f172a' : avatarBg,
                    backgroundImage: avatarBg === 'transparent' ? 'radial-gradient(#334155 1px, transparent 1px)' : undefined,
                    backgroundSize: '8px 8px'
                  }}
                >
                  {renderAvatarSvg()}
                </div>
                <span className="text-[10px] text-emerald-400 font-mono">SNS / GitHub 丸枠表示</span>
              </div>
            </div>
            {/* 1. Pyxel Native Package (.pyxres) */}
            <div className="bg-gradient-to-br from-slate-950 to-slate-900 border-2 border-rose-500/40 rounded-xl p-5 shadow-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-pixel text-xs text-rose-400 flex items-center gap-2">
                    <Package className="w-4 h-4 text-rose-400" />
                    PYXEL RESOURCE (.pyxres)
                  </span>
                  <span className="text-[10px] bg-rose-500/20 text-rose-300 font-mono px-2 py-0.5 rounded border border-rose-500/40">
                    Official Format
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mb-4">
                  Standard Pyxel binary resource file packaging image0 spritesheet and sound0 audio. Loadable directly via:
                </p>
                <code className="block bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-rose-300 mb-4">
                  pyxel.load("assets.pyxres")
                </code>
              </div>
              <button
                onClick={handleDownloadPyxres}
                disabled={isExporting !== null}
                className="w-full py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs rounded-lg shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>Download assets.pyxres</span>
              </button>
            </div>

            {/* 2. Standalone Python Script (main.py) */}
            <div className="bg-gradient-to-br from-slate-950 to-slate-900 border-2 border-amber-500/40 rounded-xl p-5 shadow-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-pixel text-xs text-amber-400 flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-amber-400" />
                    RUNNABLE GAME SCRIPT (.py)
                  </span>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 font-mono px-2 py-0.5 rounded border border-amber-500/40">
                    Ready to Play
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mb-4">
                  Complete standalone Python script embedding sprite frames and sound effects. Run immediately with:
                </p>
                <code className="block bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-amber-300 mb-4">
                  python main.py
                </code>
              </div>
              <button
                onClick={handleDownloadPython}
                disabled={isExporting !== null}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>Download main.py</span>
              </button>
            </div>

            {/* 3. PNG Spritesheet */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-xs text-slate-200 flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-emerald-400" />
                    PNG Spritesheet (1x, 2x, 4x, 8x)
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-3">
                  Lossless transparent spritesheet of all 4 frames.
                </p>

                {/* Scale & Transparent Controls */}
                <div className="flex items-center justify-between gap-2 mb-4 bg-slate-900 p-2 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">Scale:</span>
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
                    <span>Transparent</span>
                  </label>
                </div>
              </div>
              <button
                onClick={handleDownloadPng}
                disabled={!sprite || isExporting !== null}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-xs rounded-lg border border-slate-700 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG Spritesheet</span>
              </button>
            </div>

            {/* 4. Animated GIF Loop */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-xs text-slate-200 flex items-center gap-2">
                    <Film className="w-4 h-4 text-purple-400" />
                    Animated GIF Loop
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-3">
                  Endlessly looping animated GIF for Discord, GitHub README, or Twitter showcase.
                </p>

                {/* Scale & FPS Controls */}
                <div className="flex items-center justify-between gap-2 mb-4 bg-slate-900 p-2 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400 font-mono mr-1">Scale:</span>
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
                    {[4, 8, 12].map((f) => (
                      <button
                        key={f}
                        onClick={() => setGifFps(f)}
                        className={`px-2 py-0.5 text-xs font-mono rounded ${
                          gifFps === f ? 'bg-purple-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button
                onClick={handleDownloadGif}
                disabled={!sprite || isExporting !== null}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-purple-300 font-semibold text-xs rounded-lg border border-slate-700 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                <span>Download Animated GIF</span>
              </button>
            </div>

            {/* 5. 16-bit PCM WAV Audio */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-md flex flex-col justify-between md:col-span-2">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-3">
                <div>
                  <span className="font-semibold text-xs text-slate-200 flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-cyan-400" />
                    WAV Audio (16-bit 44.1kHz PCM)
                  </span>
                  <p className="text-xs text-slate-400 mt-1">
                    Crisp uncompressed audio compatible with Godot, Unity, Pygame, or any DAW.
                  </p>
                </div>
                <button
                  onClick={handleDownloadWav}
                  disabled={!sound || isExporting !== null}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold text-xs rounded-lg border border-slate-700 transition-all flex items-center gap-2 disabled:opacity-40"
                >
                  <Download className="w-4 h-4" />
                  <span>Download WAV Audio</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-500">
          <span>All assets generated using Kitao's official 16-color Pyxel specification.</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
