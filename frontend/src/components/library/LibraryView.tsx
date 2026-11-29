import React, { useState, useEffect, useRef } from 'react';
import {
  FolderArchive,
  Play,
  Edit3,
  Download,
  Trash2,
  Image as ImageIcon,
  Volume2,
  Package,
  Calendar,
  Sparkles,
  Check
} from 'lucide-react';
import { SpriteData, SoundData } from '../../types/pyxel';
import {
  fetchSavedSprites,
  deleteSpriteFromLibrary,
  fetchSavedSounds,
  deleteSoundFromLibrary,
  downloadPng,
  downloadGif,
  downloadWav
} from '../../services/api';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { playPyxelSoundLive } from '../../utils/audioSynth';

interface LibraryViewProps {
  onLoadSprite: (sprite: SpriteData) => void;
  onLoadSound: (sound: SoundData) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onLoadSprite,
  onLoadSound,
}) => {
  const [tab, setTab] = useState<'sprites' | 'sounds'>('sprites');
  const [sprites, setSprites] = useState<SpriteData[]>([]);
  const [sounds, setSounds] = useState<SoundData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [spList, sndList] = await Promise.all([
        fetchSavedSprites(),
        fetchSavedSounds(),
      ]);
      setSprites(spList);
      setSounds(sndList);
    } catch (err) {
      console.error('Failed to load library:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeleteSprite = async (id?: string) => {
    if (!id) return;
    if (!confirm('このスプライトを保管庫から削除しますか？')) return;
    await deleteSpriteFromLibrary(id);
    setSprites((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDeleteSound = async (id?: string) => {
    if (!id) return;
    if (!confirm('このサウンドを保管庫から削除しますか？')) return;
    await deleteSoundFromLibrary(id);
    setSounds((prev) => prev.filter((s) => s.id !== id));
  };

  const handlePlaySound = (snd: SoundData) => {
    setPlayingSoundId(snd.id || 'current');
    playPyxelSoundLive(snd.notes, snd.tones, snd.volumes, snd.effects, snd.speed);
    setTimeout(() => setPlayingSoundId(null), 800);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
        <div>
          <h2 className="font-pixel text-sm text-cyan-400 flex items-center gap-2">
            <FolderArchive className="w-5 h-5 text-amber-400" />
            PYXEL ASSET ARCHIVE (保管庫)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            お気に入りのスプライトやPSG効果音を無期限に保管・再編集・個別ダウンロードできます。
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center bg-slate-950 border border-slate-800 p-1 rounded-lg">
          <button
            onClick={() => setTab('sprites')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              tab === 'sprites'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>スプライト ({sprites.length})</span>
          </button>
          <button
            onClick={() => setTab('sounds')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              tab === 'sounds'
                ? 'bg-amber-500 text-slate-950 font-semibold shadow-md shadow-amber-500/25'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>効果音 ({sounds.length})</span>
          </button>
        </div>
      </div>

      {/* Main Grid View */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 font-pixel text-xs animate-pulse">
          LOADING ARCHIVE...
        </div>
      ) : tab === 'sprites' ? (
        sprites.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center space-y-3">
            <FolderArchive className="w-12 h-12 text-slate-700 mx-auto" />
            <div className="text-sm font-semibold text-slate-300">保管されているスプライトがありません</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Sprite Studio のキャンバス下にある「⭐ 保管庫に保存」ボタンを押すと、お気に入りのドット絵がここにストックされます。
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {sprites.map((sp) => (
              <SpriteCard
                key={sp.id}
                sprite={sp}
                onLoad={() => onLoadSprite(sp)}
                onDelete={() => handleDeleteSprite(sp.id)}
              />
            ))}
          </div>
        )
      ) : sounds.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center space-y-3">
          <Volume2 className="w-12 h-12 text-slate-700 mx-auto" />
          <div className="text-sm font-semibold text-slate-300">保管されている効果音がありません</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Sound Studio の「⭐ 保管庫に保存」ボタンを押すと、作成したPSGサウンドがここにストックされます。
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {sounds.map((snd) => (
            <div
              key={snd.id}
              className="bg-slate-900 border border-slate-800 hover:border-amber-500/40 rounded-xl p-4 shadow-lg flex flex-col justify-between transition-all group"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-xs text-slate-200 group-hover:text-amber-300">
                    {snd.name || 'PSG Sound'}
                  </span>
                  <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-300 px-1.5 py-0.5 rounded font-mono">
                    {snd.preset}
                  </span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800/80 mb-3 space-y-1">
                  <div className="text-[11px] font-mono text-amber-300 truncate">
                    Notes: {snd.notes}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Speed: {snd.speed} | Tones: {snd.tones}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <button
                  onClick={() => handlePlaySound(snd)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    playingSoundId === snd.id
                      ? 'bg-amber-400 text-slate-950 scale-105'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>再生</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onLoadSound(snd)}
                    className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
                    title="エディタに読み込む"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => downloadWav(snd)}
                    className="p-1.5 text-slate-400 hover:text-cyan-400 rounded hover:bg-slate-800 transition-colors"
                    title="WAVダウンロード"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteSound(snd.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors"
                    title="削除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// --- Animated Thumbnail Card for Sprite ---
const SpriteCard: React.FC<{
  sprite: SpriteData;
  onLoad: () => void;
  onDelete: () => void;
}> = ({ sprite, onLoad, onDelete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [frameIdx, setFrameIdx] = useState<number>(0);

  useEffect(() => {
    const frames = sprite.frames || [];
    if (frames.length <= 1) return;
    const interval = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, 150);
    return () => clearInterval(interval);
  }, [sprite.frames]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = sprite.size || (sprite.frames?.[0]?.length || 16);
    const scale = 5;
    canvas.width = size * scale;
    canvas.height = size * scale;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const fData = sprite.frames?.[frameIdx] || [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const colIdx = fData[r]?.[c] ?? 0;
        if (colIdx !== 0) {
          ctx.fillStyle = PYXEL_PALETTE[colIdx].hex;
          ctx.fillRect(c * scale, r * scale, scale, scale);
        }
      }
    }
  }, [frameIdx, sprite]);

  return (
    <div className="bg-slate-900 border border-slate-800 hover:border-rose-500/40 rounded-xl p-4 shadow-lg flex flex-col justify-between transition-all group">
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="font-bold text-xs text-slate-200 group-hover:text-rose-400 truncate max-w-[120px]">
            {sprite.name || 'Sprite'}
          </span>
          <span className="text-[10px] bg-rose-500/10 border border-rose-500/30 text-rose-300 px-1.5 py-0.5 rounded font-mono">
            {sprite.archetype || '16x16'}
          </span>
        </div>

        {/* Viewport */}
        <div className="relative p-3 bg-slate-950 border border-slate-800/80 rounded-lg flex items-center justify-center min-h-[100px] mb-3">
          <canvas ref={canvasRef} className="pixelated drop-shadow-md" />
        </div>
      </div>

      {/* Card Actions */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
        <button
          onClick={onLoad}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-semibold shadow-sm transition-all"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>編集</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            onClick={() => downloadPng(sprite, 4, true)}
            className="p-1.5 text-slate-400 hover:text-emerald-400 rounded hover:bg-slate-800 transition-colors"
            title="PNGダウンロード"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors"
            title="削除"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
