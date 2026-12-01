import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, FastForward } from 'lucide-react';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { PaletteColor } from '../../types/pyxel';

interface AnimationPreviewProps {
  frames: number[][][];
  size: number;
  palette?: PaletteColor[];
}

export const AnimationPreview: React.FC<AnimationPreviewProps> = ({ frames, size, palette = PYXEL_PALETTE }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [fps, setFps] = useState<number>(8);
  const [scale, setScale] = useState<number>(size === 64 ? 3 : size === 32 ? 4 : 8);

  useEffect(() => {
    setScale(size === 64 ? 3 : size === 32 ? 4 : 8);
  }, [size]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentFrame((prev) => (prev + 1) % frames.length);
    }, 1000 / fps);
    return () => clearInterval(interval);
  }, [isPlaying, fps, frames.length]);

  // Render animated frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = size * scale;
    canvas.height = size * scale;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const frameData = frames[currentFrame] || [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const colorIdx = frameData[r]?.[c] ?? 0;
        if (colorIdx !== 0) {
          ctx.fillStyle = palette[colorIdx]?.hex || '#ffffff';
          ctx.fillRect(c * scale, r * scale, scale, scale);
        }
      }
    }
  }, [currentFrame, frames, size, scale, palette]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-slate-300 tracking-wider uppercase flex items-center gap-1.5">
          <FastForward className="w-3.5 h-3.5 text-amber-400" />
          Animation Preview
        </span>
        <span className="text-[11px] font-mono text-slate-400">
          Frame {currentFrame + 1}/{frames.length}
        </span>
      </div>

      {/* Main Animated Viewport with Retro TV border effect */}
      <div className="relative p-3 bg-slate-950 border-2 border-slate-800 rounded-xl flex items-center justify-center min-w-[160px] min-h-[160px] shadow-inner">
        {/* Subtle retro scanline backdrop */}
        <div
          className="absolute inset-0 opacity-10 pointer-events-none rounded-xl"
          style={{
            backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, #000 2px, #000 4px)',
          }}
        />
        <canvas ref={canvasRef} className="pixelated drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]" />
      </div>

      {/* Playback Controls */}
      <div className="w-full mt-4 flex items-center justify-between gap-3">
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow ${
            isPlaying
              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
              : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
          }`}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        {/* FPS Slider */}
        <div className="flex items-center gap-2 flex-1 max-w-[140px]">
          <span className="text-[11px] text-slate-400 font-mono">{fps} FPS</span>
          <input
            type="range"
            min={2}
            max={20}
            step={2}
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
            className="w-full accent-rose-500 bg-slate-800 h-1.5 rounded-lg cursor-pointer"
          />
        </div>

        {/* Zoom Selector */}
        <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded border border-slate-800">
          {(size === 64 ? [2, 3, 4, 6] : [4, 8, 12]).map((s) => (
            <button
              key={s}
              onClick={() => setScale(s)}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${
                scale === s ? 'bg-slate-800 text-white font-bold' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Spritesheet Strip Preview */}
      <div className="w-full mt-4 pt-3 border-t border-slate-800/80">
        <div className="text-[11px] text-slate-400 mb-2 font-mono flex items-center justify-between">
          <span>Spritesheet Strip</span>
          <span>4 Frames</span>
        </div>
        <div className="grid grid-cols-4 gap-2 bg-slate-950 p-2 rounded-lg border border-slate-800">
          {frames.map((frame, idx) => (
            <div
              key={idx}
              className={`relative border rounded p-1 flex items-center justify-center transition-all cursor-pointer ${
                currentFrame === idx
                  ? 'border-amber-400 bg-slate-900 shadow-sm shadow-amber-400/20'
                  : 'border-slate-800/80 hover:border-slate-700'
              }`}
              onClick={() => {
                setCurrentFrame(idx);
                setIsPlaying(false);
              }}
            >
              <span className="absolute top-0.5 left-1 text-[8px] font-mono text-slate-500">
                F{idx + 1}
              </span>
              <MiniCanvas frame={frame} size={size} palette={palette} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// Mini canvas helper for thumbnail strip
const MiniCanvas: React.FC<{ frame: number[][]; size: number; palette: PaletteColor[] }> = ({ frame, size, palette }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = size >= 64 ? 1 : size >= 32 ? 2 : 3;
    canvas.width = size * scale;
    canvas.height = size * scale;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const colorIdx = frame[r]?.[c] ?? 0;
        if (colorIdx !== 0) {
          ctx.fillStyle = palette[colorIdx]?.hex || '#ffffff';
          ctx.fillRect(c * scale, r * scale, scale, scale);
        }
      }
    }
  }, [frame, size, palette]);

  return <canvas ref={canvasRef} className="pixelated my-1 w-full h-auto max-w-[48px] aspect-square object-contain" />;
};
