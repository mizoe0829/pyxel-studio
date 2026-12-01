import React, { useState, useEffect } from 'react';
import { Plus, Pipette, RotateCcw, Palette } from 'lucide-react';
import { PaletteColor } from '../../types/pyxel';
import { PALETTE_PRESETS } from '../../utils/pyxelConstants';

interface PaletteBarProps {
  selectedColorIndex: number;
  onSelectColor: (index: number) => void;
  paletteId: string;
  onChangePalette: (presetId: string) => void;
  currentPalette: PaletteColor[];
  onUpdatePaletteColor?: (index: number, hex: string) => void;
  onAddCustomColor?: (hex: string) => void;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

const MAX_VISIBLE_SWATCHES = 64;

export const PaletteBar: React.FC<PaletteBarProps> = ({
  selectedColorIndex,
  onSelectColor,
  paletteId,
  onChangePalette,
  currentPalette,
  onUpdatePaletteColor,
  onAddCustomColor,
}) => {
  const activeColor = currentPalette[selectedColorIndex] || currentPalette[0];
  const [hexInput, setHexInput] = useState<string>(activeColor?.hex || '#FF004D');
  const [newColorHex, setNewColorHex] = useState<string>('#38BDF8');

  useEffect(() => {
    if (activeColor?.hex) {
      setHexInput(activeColor.hex.toUpperCase());
    }
  }, [activeColor?.hex, selectedColorIndex]);

  const handleHexCommit = (raw: string) => {
    const cleaned = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned) && selectedColorIndex > 0 && onUpdatePaletteColor) {
      onUpdatePaletteColor(selectedColorIndex, cleaned.toUpperCase());
    }
  };

  // Limit rendered swatches to keep DOM ultra-fast even for Full-RGB (1000+ colors) images
  const visibleSwatches = currentPalette.slice(0, MAX_VISIBLE_SWATCHES);
  const hiddenCount = Math.max(0, currentPalette.length - MAX_VISIBLE_SWATCHES);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 shadow-lg w-full">
      {/* Top Row: Preset Switcher + RGB Editor Controls */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 mb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-300 tracking-wider uppercase flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-rose-400" />
            Palette:
          </span>

          {/* Preset Selector */}
          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 flex-wrap">
            {PALETTE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangePalette(p.id)}
                className={`px-2 py-0.5 text-[10px] rounded font-medium transition-all ${
                  paletteId === p.id
                    ? 'bg-rose-500 text-white font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={`${p.hardware} (${p.name})`}
              >
                {p.name}
              </button>
            ))}
            {paletteId === 'custom' && (
              <span className="px-2 py-0.5 text-[10px] rounded font-semibold bg-gradient-to-r from-cyan-500 to-purple-500 text-white shadow-sm">
                Custom RGB ({currentPalette.length - 1}色)
              </span>
            )}
          </div>

          {paletteId === 'custom' && (
            <button
              type="button"
              onClick={() => onChangePalette('pyxel')}
              className="flex items-center gap-1 px-2 py-0.5 text-[10px] text-slate-400 hover:text-white bg-slate-950 border border-slate-800 rounded-md transition-colors"
              title="Pyxel標準16色パレットに戻す"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Pyxel16へ戻す</span>
            </button>
          )}
        </div>

        {/* Active Color RGB Picker & Add New RGB Color */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Edit Currently Selected Color */}
          {onUpdatePaletteColor && (
            <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono">
                #{selectedColorIndex}
              </span>
              {selectedColorIndex === 0 ? (
                <span className="text-[10px] text-slate-500 font-mono px-1">透過 (Transparent)</span>
              ) : (
                <>
                  <label
                    className="relative w-5 h-5 rounded border border-slate-600 cursor-pointer overflow-hidden shrink-0 shadow-inner"
                    style={{ backgroundColor: activeColor?.hex || '#000000' }}
                    title="クリックして選択中の色をRGBで自由に編集（キャンバス上の同色も即時反映）"
                  >
                    <input
                      type="color"
                      value={activeColor?.hex || '#ffffff'}
                      onChange={(e) => onUpdatePaletteColor(selectedColorIndex, e.target.value.toUpperCase())}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                    />
                  </label>
                  <input
                    type="text"
                    value={hexInput}
                    onChange={(e) => {
                      setHexInput(e.target.value);
                      if (/^#?[0-9a-fA-F]{6}$/.test(e.target.value.trim())) {
                        handleHexCommit(e.target.value);
                      }
                    }}
                    onBlur={() => handleHexCommit(hexInput)}
                    className="w-[62px] bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-[10px] font-mono text-slate-200 focus:outline-none focus:border-cyan-400"
                    title="HEXカラーコードを直接入力 (例: #FF004D)"
                  />
                </>
              )}
            </div>
          )}

          {/* Add Arbitrary New RGB Color */}
          {onAddCustomColor && (
            <div className="flex items-center gap-1 bg-slate-950 px-2 py-1 rounded-lg border border-cyan-500/30">
              <label
                className="relative w-5 h-5 rounded border border-cyan-400/60 cursor-pointer overflow-hidden shrink-0"
                style={{ backgroundColor: newColorHex }}
                title="新しく追加するRGB色を選ぶ"
              >
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => onAddCustomColor(newColorHex)}
                className="flex items-center gap-0.5 px-1.5 py-0.5 bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 hover:text-white rounded text-[10px] font-semibold transition-colors"
                title="選んだRGB色を新しいパレット色として追加し、そのままペンで描けます"
              >
                <Plus className="w-3 h-3" />
                <span>RGB追加</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Swatch Grid */}
      <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5 max-h-28 overflow-y-auto pr-0.5">
        {visibleSwatches.map((c: PaletteColor) => {
          const isSelected = selectedColorIndex === c.index;
          const light = isLightHex(c.hex);
          return (
            <button
              key={c.index}
              type="button"
              onClick={() => onSelectColor(c.index)}
              title={`#${c.index} ${c.name} (${c.hex})${c.index === 0 ? ' - 透過 / 背景' : ''}`}
              className={`group relative h-7 rounded-md transition-all flex items-center justify-center border ${
                isSelected
                  ? 'border-white scale-110 shadow-lg shadow-white/25 z-10'
                  : 'border-slate-800/80 hover:scale-105 hover:border-slate-400'
              }`}
              style={{ backgroundColor: c.hex }}
            >
              {c.index === 0 && (
                <span className="text-[9px] text-slate-500 font-mono font-bold select-none">
                  0
                </span>
              )}
              {isSelected && c.index !== 0 && (
                <div className={`w-2 h-2 rounded-full ${light ? 'bg-black' : 'bg-white'}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* Overflow indicator for Full-RGB images */}
      {hiddenCount > 0 && (
        <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-400 bg-slate-950/70 px-2.5 py-1 rounded-md border border-slate-800">
          <span className="flex items-center gap-1.5 text-cyan-300">
            <Pipette className="w-3 h-3" />
            フルRGBモード稼働中（全 {currentPalette.length - 1} 色中 {MAX_VISIBLE_SWATCHES - 1} 色を表示）
          </span>
          <span>残りの {hiddenCount} 色はキャンバスのスポイトで自在に取得できます</span>
        </div>
      )}
    </div>
  );
};
