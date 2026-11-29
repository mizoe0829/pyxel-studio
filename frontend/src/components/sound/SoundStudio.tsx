import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2,
  Play,
  RotateCcw,
  Sparkles,
  Download,
  Copy,
  Check,
  Radio,
  Sliders,
  Wand2
} from 'lucide-react';
import { SoundData, SoundPreset, SoundGenerateRequest } from '../../types/pyxel';
import { playPyxelSoundLive, playWavBase64 } from '../../utils/audioSynth';
import { generateSound, downloadWav } from '../../services/api';

const PRESETS: { id: SoundPreset; label: string; icon: string; desc: string }[] = [
  { id: 'jump', label: 'Jump', icon: '🦘', desc: 'Upward pitch slide' },
  { id: 'laser', label: 'Laser', icon: '⚡', desc: 'Fast descending square beam' },
  { id: 'explosion', label: 'Explosion', icon: '💥', desc: 'Low noise with fade envelope' },
  { id: 'coin', label: 'Coin', icon: '🪙', desc: 'Two-tone bright chime' },
  { id: 'powerup', label: 'Powerup', icon: '🌟', desc: 'Rising arpeggio' },
  { id: 'hit', label: 'Hit / Hurt', icon: '🩸', desc: 'Sudden punch impact' },
  { id: 'blip', label: 'Blip', icon: '🔘', desc: 'UI confirm beep' },
  { id: 'random', label: 'Random', icon: '🎲', desc: 'PSG procedural mutation' },
];

interface SoundStudioProps {
  currentSound: SoundData | null;
  onUpdateSound: (sound: SoundData) => void;
  onSaveToLibrary?: (sound: SoundData) => void;
}

export const SoundStudio: React.FC<SoundStudioProps> = ({
  currentSound,
  onUpdateSound,
  onSaveToLibrary,
}) => {
  const [notes, setNotes] = useState<string>(currentSound?.notes || 'f1 a1 c2 f2 a2');
  const [tones, setTones] = useState<string>(currentSound?.tones || 's s s s s');
  const [volumes, setVolumes] = useState<string>(currentSound?.volumes || '7 7 6 5 3');
  const [effects, setEffects] = useState<string>(currentSound?.effects || 'n n n n f');
  const [speed, setSpeed] = useState<number>(currentSound?.speed || 3);
  const [prompt, setPrompt] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync internal state when currentSound changes externally
  useEffect(() => {
    if (currentSound) {
      setNotes(currentSound.notes);
      setTones(currentSound.tones);
      setVolumes(currentSound.volumes);
      setEffects(currentSound.effects);
      setSpeed(currentSound.speed);
    }
  }, [currentSound]);

  // Visualizer loop
  useEffect(() => {
    let animId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0;
    const render = () => {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Grid lines
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, canvas.height / 2);
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();

      if (isPlaying) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x < canvas.width; x++) {
          const y = canvas.height / 2 + Math.sin(x * 0.08 + phase) * (canvas.height * 0.35) * Math.sin(phase * 0.5);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        phase += 0.25;
      } else {
        // Flatline with subtle idle noise
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  const handlePlay = () => {
    setIsPlaying(true);
    playPyxelSoundLive(notes, tones, volumes, effects, speed);
    const duration = (notes.split(/\s+/).length * (speed / 120) + 0.1) * 1000;
    setTimeout(() => setIsPlaying(false), Math.max(300, duration));
  };

  const handlePresetSelect = async (presetId: SoundPreset) => {
    setIsGenerating(true);
    try {
      const result = await generateSound({ preset: presetId });
      onUpdateSound(result);
      setNotes(result.notes);
      setTones(result.tones);
      setVolumes(result.volumes);
      setEffects(result.effects);
      setSpeed(result.speed);

      // Auto-play generated sound
      playPyxelSoundLive(result.notes, result.tones, result.volumes, result.effects, result.speed);
      setIsPlaying(true);
      setTimeout(() => setIsPlaying(false), 600);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePromptGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim()) return;
    setIsGenerating(true);
    try {
      const result = await generateSound({ preset: 'random', prompt: prompt.trim() });
      onUpdateSound(result);
      setNotes(result.notes);
      setTones(result.tones);
      setVolumes(result.volumes);
      setEffects(result.effects);
      setSpeed(result.speed);
      playPyxelSoundLive(result.notes, result.tones, result.volumes, result.effects, result.speed);
      setIsPlaying(true);
      setTimeout(() => setIsPlaying(false), 600);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const pyxelCode = `pyxel.sound(0).set(\n  "${notes}",\n  "${tones}",\n  "${volumes}",\n  "${effects}",\n  ${speed}\n)\npyxel.play(0, 0)`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(pyxelCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadWav = () => {
    const soundObj: SoundData = {
      id: currentSound?.id || 'sound',
      name: currentSound?.name || 'sound_effect',
      preset: currentSound?.preset || 'custom',
      notes,
      tones,
      volumes,
      effects,
      speed,
      code_snippet: pyxelCode,
    };
    downloadWav(soundObj);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg">
        <div>
          <h2 className="font-pixel text-sm text-amber-400 flex items-center gap-2">
            <Radio className="w-4 h-4 text-rose-500 animate-pulse" />
            PYXEL PSG SOUND SYNTHESIZER
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Authentic 4-channel retro sound generator compatible with <code className="text-amber-300">pyxel.sound(n).set()</code>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handlePlay}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-bold rounded-lg text-xs shadow-lg shadow-amber-400/20 transition-all hover:scale-105 active:scale-95"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>PLAY SOUND</span>
          </button>
          {onSaveToLibrary && (
            <button
              onClick={() => {
                const soundObj: SoundData = {
                  id: currentSound?.id || 'sound',
                  name: currentSound?.name || 'sound_effect',
                  preset: currentSound?.preset || 'custom',
                  notes,
                  tones,
                  volumes,
                  effects,
                  speed,
                  code_snippet: pyxelCode,
                };
                onSaveToLibrary(soundObj);
                setSaveToast(true);
                setTimeout(() => setSaveToast(false), 2000);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
                saveToast
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
              }`}
            >
              <span>{saveToast ? '✓ 保管しました！' : '⭐ 保管庫に保存'}</span>
            </button>
          )}
          <button
            onClick={handleDownloadWav}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded-lg text-xs border border-slate-800 transition-all"
            title="Download 16-bit 44.1kHz PCM WAV"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>WAV</span>
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Presets & Prompt */}
        <div className="lg:col-span-5 space-y-4">
          {/* Preset Buttons */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl">
            <h3 className="text-xs font-semibold text-slate-300 mb-3 flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              SND FX PRESETS
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handlePresetSelect(p.id)}
                  disabled={isGenerating}
                  className="flex items-center gap-2 p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800/80 hover:border-amber-400/50 rounded-lg text-left transition-all group"
                >
                  <span className="text-lg group-hover:scale-110 transition-transform">{p.icon}</span>
                  <div>
                    <div className="text-xs font-bold text-slate-200 group-hover:text-amber-300">{p.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{p.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Prompt Steering */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl">
            <h3 className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5 uppercase tracking-wider">
              <Wand2 className="w-3.5 h-3.5 text-rose-400" />
              AI Prompt Synthesis
            </h3>
            <form onSubmit={handlePromptGenerate} className="space-y-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. golden coin ding, dragon explosion..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={isGenerating || !prompt.trim()}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-xs rounded-lg border border-slate-700 transition-all disabled:opacity-40"
              >
                Synthesize from Prompt
              </button>
            </form>
          </div>

          {/* Waveform Visualizer */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-400 font-mono">OSCILLOSCOPE</span>
              <span className="text-[10px] text-amber-400/80 font-mono">16-BIT 44.1kHz</span>
            </div>
            <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950">
              <canvas ref={canvasRef} width={400} height={100} className="w-full h-24 block" />
            </div>
          </div>
        </div>

        {/* Right: MML Parameter Editor & Python Code */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl space-y-4">
            <h3 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              Pyxel Sound Parameters (MML)
            </h3>

            {/* Notes */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-300">Notes (Pitch)</label>
                <span className="text-[10px] text-slate-500 font-mono">c0..b4, r (rest)</span>
              </div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-xs text-amber-300 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Tones */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-300">Tones (Waveforms)</label>
                <span className="text-[10px] text-slate-500 font-mono">s:square, t:tri, n:noise, p:pulse</span>
              </div>
              <input
                type="text"
                value={tones}
                onChange={(e) => setTones(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-xs text-cyan-300 focus:outline-none focus:border-cyan-400"
              />
            </div>

            {/* Volumes */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-300">Volumes</label>
                <span className="text-[10px] text-slate-500 font-mono">0 (mute) .. 7 (loudest)</span>
              </div>
              <input
                type="text"
                value={volumes}
                onChange={(e) => setVolumes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-xs text-emerald-300 focus:outline-none focus:border-emerald-400"
              />
            </div>

            {/* Effects */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-300">Effects</label>
                <span className="text-[10px] text-slate-500 font-mono">n:none, s:slide, v:vibrato, f:fade</span>
              </div>
              <input
                type="text"
                value={effects}
                onChange={(e) => setEffects(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-xs text-rose-300 focus:outline-none focus:border-rose-400"
              />
            </div>

            {/* Speed Slider */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-300">Speed (Ticks per note)</label>
                <span className="text-xs font-mono text-amber-400 font-bold">{speed}</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-full accent-amber-400 bg-slate-800 h-2 rounded cursor-pointer"
              />
            </div>
          </div>

          {/* Pyxel Code Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-400 font-mono">PYTHON CODE SNIPPET</span>
              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 bg-slate-950 px-2.5 py-1 rounded border border-slate-800 transition-colors"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="bg-slate-950 p-3 rounded-lg border border-slate-800/80 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
              {pyxelCode}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
