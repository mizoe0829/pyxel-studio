import React, { useState } from 'react';
import { Sparkles, Dices, Layers, Palette, Wand2 } from 'lucide-react';
import { SpriteArchetype, SpriteTheme, SpriteGenerateRequest } from '../../types/pyxel';

interface GeneratorControlsProps {
  onGenerate: (req: SpriteGenerateRequest) => void;
  isLoading: boolean;
}

const ARCHETYPES: { id: SpriteArchetype; label: string; icon: string }[] = [
  { id: 'character', label: 'Character', icon: '🧙‍♂️' },
  { id: 'monster', label: 'Monster', icon: '👾' },
  { id: 'item', label: 'Item / Gear', icon: '🗡️' },
  { id: 'tile', label: 'Tile / Prop', icon: '🧱' },
];

const THEMES: { id: SpriteTheme; label: string; color: string }[] = [
  { id: 'classic', label: 'Classic', color: 'from-amber-400 to-rose-400' },
  { id: 'fire', label: 'Fire & Magma', color: 'from-red-500 to-orange-400' },
  { id: 'ice', label: 'Ice & Crystal', color: 'from-cyan-400 to-blue-500' },
  { id: 'dungeon', label: 'Dark Dungeon', color: 'from-purple-500 to-slate-700' },
  { id: 'forest', label: 'Ancient Forest', color: 'from-emerald-400 to-lime-500' },
  { id: 'cyber', label: 'Neon Cyber', color: 'from-pink-500 to-cyan-400' },
];

const ARCHETYPE_SUGGESTIONS: Record<SpriteArchetype, string[]> = {
  character: [
    'fire knight with sword',
    'cyberpunk ninja',
    'golden paladin',
    'ice sorcerer',
    'forest archer',
  ],
  monster: [
    'poison slime',
    'ice dragon boss',
    'shadow ghost',
    'flame bat',
    'one-eyed cyclops',
  ],
  item: [
    'red healing potion',
    'legendary flame sword',
    'golden dungeon key',
    'royal treasure chest',
    'shiny gold coin',
    'ruby magic ring',
    'ancient spell book',
    'mithril shield',
  ],
  tile: [
    'ancient dungeon brick',
    'mossy castle stone',
    'lava fissure wall',
    'wooden treasure crate',
  ],
};

export const GeneratorControls: React.FC<GeneratorControlsProps> = ({
  onGenerate,
  isLoading,
}) => {
  const [archetype, setArchetype] = useState<SpriteArchetype>('character');
  const [theme, setTheme] = useState<SpriteTheme>('classic');
  const [size, setSize] = useState<8 | 16 | 32 | 64>(16);
  const [prompt, setPrompt] = useState<string>('');
  const [generationMode, setGenerationMode] = useState<'masterpiece' | 'fast' | 'offline'>('masterpiece');
  const [symmetry, setSymmetry] = useState<boolean>(true);
  const [density, setDensity] = useState<number>(0.65);

  const handleArchetypeChange = (newArch: SpriteArchetype) => {
    setArchetype(newArch);
    if (newArch === 'item') {
      setSymmetry(false); // Items look natural with diagonal / dynamic perspective
    } else if (newArch === 'character' || newArch === 'monster') {
      setSymmetry(true);
    }
  };

  const currentSuggestions = ARCHETYPE_SUGGESTIONS[archetype] || ARCHETYPE_SUGGESTIONS.character;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onGenerate({
      archetype,
      theme,
      size,
      seed: Math.floor(Math.random() * 1000000),
      prompt: generationMode !== 'offline' && prompt.trim() ? prompt.trim() : undefined,
      model_mode: generationMode,
      symmetry,
      density,
      generate_animation: true,
    });
  };

  const handleRandomize = () => {
    const randomArchetype = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)].id;
    const randomTheme = THEMES[Math.floor(Math.random() * THEMES.length)].id;
    setArchetype(randomArchetype);
    setTheme(randomTheme);
    // Fast instant procedural generation for quick clicking
    onGenerate({
      archetype: randomArchetype,
      theme: randomTheme,
      size,
      seed: Math.floor(Math.random() * 1000000),
      prompt: undefined, // instant fast generation!
      model_mode: 'offline',
      symmetry: randomArchetype !== 'item' ? true : Math.random() > 0.4,
      density: 0.55 + Math.random() * 0.25,
      generate_animation: true,
    });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-pixel text-xs text-rose-400 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          PROCEDURAL GENERATOR
        </h3>
        <button
          onClick={handleRandomize}
          disabled={isLoading}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-950 hover:bg-slate-800 text-slate-300 rounded-lg text-xs border border-slate-800 transition-all"
          title="Randomize Parameters & Generate"
        >
          <Dices className="w-3.5 h-3.5 text-rose-400" />
          <span>Surprise Me</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Engine Mode Selector */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-400 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              AI Quality & Engine Mode
            </span>
            <span className="text-[10px] text-slate-500 font-normal">
              {generationMode === 'fast' && '⚡ 1~2s response, unlimited'}
              {generationMode === 'masterpiece' && '👑 Ultra detailed, daily limit'}
              {generationMode === 'offline' && '🚀 Instant 0.01s, no API'}
            </span>
          </label>
          <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setGenerationMode('masterpiece')}
              className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-all ${
                generationMode === 'masterpiece'
                  ? 'bg-gradient-to-r from-purple-600 via-rose-500 to-amber-500 text-white shadow-lg shadow-purple-500/25 font-semibold border border-purple-400/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
              title="Gemini 3.8 Masterpiece: 最高峰の美術センス・ハイライト・エフェクト"
            >
              <span>👑 神作画 (3.8)</span>
            </button>
            <button
              type="button"
              onClick={() => setGenerationMode('fast')}
              className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-all ${
                generationMode === 'fast'
                  ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-md font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
              title="高速AI: 1〜2秒応答・回数制限なしのサブモード"
            >
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>✨ 高速AI</span>
            </button>
            <button
              type="button"
              onClick={() => setGenerationMode('offline')}
              className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-all ${
                generationMode === 'offline'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
              title="即時オフライン: API不要 (0.01秒)"
            >
              <span>⚡ 即時 (0.01s)</span>
            </button>
          </div>
        </div>

        {/* Natural Language Prompt Steering */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-rose-400" />
            Prompt Steering (Optional)
          </label>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              archetype === 'item'
                ? "e.g. red healing potion, golden key, treasure chest, gold coin..."
                : archetype === 'monster'
                ? "e.g. poison slime, ice dragon, shadow ghost..."
                : "e.g. fire knight with sword, cyberpunk ninja, golden paladin..."
            }
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
          />
          {/* Quick chips */}
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            <span className="text-[10px] text-slate-500">
              {archetype === 'item' ? 'Icon Presets:' : 'Suggestions:'}
            </span>
            {currentSuggestions.slice(0, 6).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setPrompt(s)}
                className="text-[10px] bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 px-2 py-0.5 rounded border border-slate-800 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Archetype Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            Archetype
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ARCHETYPES.map((arch) => (
              <button
                key={arch.id}
                type="button"
                onClick={() => handleArchetypeChange(arch.id)}
                className={`flex items-center gap-2 p-2 rounded-lg text-xs font-medium border transition-all text-left ${
                  archetype === arch.id
                    ? 'border-rose-500 bg-rose-500/10 text-white shadow-sm shadow-rose-500/20'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <span className="text-sm">{arch.icon}</span>
                <span>{arch.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Theme Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-emerald-400" />
            Color Theme (Pyxel 16 Subsets)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => setTheme(th.id)}
                className={`relative flex items-center gap-2 p-2 rounded-lg text-xs font-medium border transition-all text-left overflow-hidden ${
                  theme === th.id
                    ? 'border-amber-400 bg-amber-400/10 text-white shadow-sm shadow-amber-400/20'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <div className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${th.color}`} />
                <span>{th.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Size & Generation Settings */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Canvas Size</label>
            <div className="grid grid-cols-4 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setSize(8)}
                className={`py-1 text-[11px] font-mono font-medium rounded transition-colors ${
                  size === 8 ? 'bg-rose-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="8x8 Tiny Icon (Pico-8 / Retro)"
              >
                8x8
              </button>
              <button
                type="button"
                onClick={() => setSize(16)}
                className={`py-1 text-[11px] font-mono font-medium rounded transition-colors ${
                  size === 16 ? 'bg-rose-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="16x16 Classic Pyxel"
              >
                16x16
              </button>
              <button
                type="button"
                onClick={() => setSize(32)}
                className={`py-1 text-[11px] font-mono font-medium rounded transition-colors ${
                  size === 32 ? 'bg-rose-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="32x32 Hi-Bit (SFC / GBA / Modern Pixel)"
              >
                32x32
              </button>
              <button
                type="button"
                onClick={() => setSize(64)}
                className={`py-1 text-[11px] font-mono font-medium rounded transition-colors ${
                  size === 64 ? 'bg-rose-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
                title="64x64 Masterpiece Hi-Bit (NeoGeo / Arcade)"
              >
                64x64
              </button>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-slate-400">Pixel Density</label>
              <span className="text-[11px] font-mono text-slate-500">{Math.round(density * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={0.9}
              step={0.05}
              value={density}
              onChange={(e) => setDensity(Number(e.target.value))}
              className="w-full accent-rose-500 bg-slate-800 h-2 rounded cursor-pointer mt-1.5"
            />
          </div>
        </div>

        {/* Generate Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-rose-500 via-rose-600 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white font-pixel text-xs tracking-wider rounded-xl shadow-lg shadow-rose-500/25 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <span className="flex items-center gap-2">
              <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
              {generationMode === 'masterpiece'
                ? 'GEMINI 3.8 MASTERPIECE CRAFTING...'
                : generationMode === 'fast'
                ? 'GEMINI FLASH CRAFTING (1~2s)...'
                : 'SYNTHESIZING...'}
            </span>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>
                {generationMode === 'masterpiece'
                  ? 'GENERATE MASTERPIECE (GEMINI 3.8)'
                  : generationMode === 'fast'
                  ? 'GENERATE WITH HIGH-ART FAST AI'
                  : 'INSTANT GENERATE (0.01s)'}
              </span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
