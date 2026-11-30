import React from 'react';
import { PaletteColor } from '../../types/pyxel';
import { PALETTE_PRESETS } from '../../utils/pyxelConstants';

interface PaletteBarProps {
  selectedColorIndex: number;
  onSelectColor: (index: number) => void;
  paletteId: string;
  onChangePalette: (presetId: string) => void;
  currentPalette: PaletteColor[];
}

export const PaletteBar: React.FC<PaletteBarProps> = ({
  selectedColorIndex,
  onSelectColor,
  paletteId,
  onChangePalette,
  currentPalette,
}) => {
  const activeColor = currentPalette[selectedColorIndex] || currentPalette[0];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 shadow-lg">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-300 tracking-wider uppercase flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
            Hardware Palette:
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
          </div>
        </div>

        <span className="text-[11px] text-slate-400 font-mono">
          Color #{selectedColorIndex} ({activeColor.name})
        </span>
      </div>

      <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5">
        {currentPalette.map((c: PaletteColor) => {
          const isSelected = selectedColorIndex === c.index;
          return (
            <button
              key={c.index}
              onClick={() => onSelectColor(c.index)}
              title={`#${c.index} ${c.name} (${c.hex})${c.index === 0 ? ' - Default Transparent / Background' : ''}`}
              className={`group relative h-8 rounded-md transition-all flex items-center justify-center border ${
                isSelected
                  ? 'border-white scale-110 shadow-lg shadow-white/20 z-10'
                  : 'border-slate-800/80 hover:scale-105 hover:border-slate-500'
              }`}
              style={{ backgroundColor: c.hex }}
            >
              {c.index === 0 && (
                <span className="text-[9px] text-slate-500 font-mono font-bold select-none">
                  0
                </span>
              )}
              {isSelected && c.index !== 0 && (
                <div className={`w-2 h-2 rounded-full ${c.index === 7 || c.index === 10 || c.index === 15 ? 'bg-black' : 'bg-white'}`} />
              )}
              {/* Tooltip on hover */}
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-950 text-white text-[10px] px-1.5 py-0.5 rounded shadow pointer-events-none whitespace-nowrap z-20 font-mono border border-slate-800">
                {c.index}:{c.name}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
