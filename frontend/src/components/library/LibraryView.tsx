import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FolderArchive,
  Play,
  Edit3,
  Download,
  Trash2,
  Image as ImageIcon,
  Volume2,
  Check,
  Edit2,
  X,
  Star,
  Search,
  Tag,
  Plus
} from 'lucide-react';
import { SpriteData, SoundData } from '../../types/pyxel';
import {
  fetchSavedSprites,
  deleteSpriteFromLibrary,
  renameSpriteInLibrary,
  updateSpriteMetadataInLibrary,
  fetchSavedSounds,
  deleteSoundFromLibrary,
  renameSoundInLibrary,
  downloadAvatarPng,
  downloadGif,
  downloadWav
} from '../../services/api';
import { PYXEL_PALETTE } from '../../utils/pyxelConstants';
import { playPyxelSoundLive } from '../../utils/audioSynth';

interface LibraryViewProps {
  onLoadSprite: (sprite: SpriteData) => void;
  onLoadSound: (sound: SoundData) => void;
  onSpriteRenamed?: (id: string, newName: string) => void;
  onSpriteDeleted?: (id: string) => void;
  onSoundRenamed?: (id: string, newName: string) => void;
  onSoundDeleted?: (id: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onLoadSprite,
  onLoadSound,
  onSpriteRenamed,
  onSpriteDeleted,
  onSoundRenamed,
  onSoundDeleted,
}) => {
  const [tab, setTab] = useState<'sprites' | 'sounds'>('sprites');
  const [sprites, setSprites] = useState<SpriteData[]>([]);
  const [sounds, setSounds] = useState<SoundData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);

  // Filter & Search state for Sprites
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sizeFilter, setSizeFilter] = useState<number | 'all'>('all');
  const [pinnedOnly, setPinnedOnly] = useState<boolean>(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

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
    onSpriteDeleted?.(id);
  };

  const handleRenameSprite = async (id: string, newName: string) => {
    const ok = await renameSpriteInLibrary(id, newName);
    if (ok) {
      setSprites((prev) =>
        prev.map((s) => (s.id === id ? { ...s, name: newName } : s))
      );
      onSpriteRenamed?.(id, newName);
    }
  };

  const handleTogglePinSprite = async (id: string, nextPinned: boolean) => {
    setSprites((prev) =>
      prev.map((s) => (s.id === id ? { ...s, pinned: nextPinned } : s))
    );
    const updated = await updateSpriteMetadataInLibrary(id, { pinned: nextPinned });
    if (!updated) {
      // Rollback on error
      setSprites((prev) =>
        prev.map((s) => (s.id === id ? { ...s, pinned: !nextPinned } : s))
      );
    }
  };

  const handleUpdateSpriteTags = async (id: string, nextTags: string[]) => {
    const prevSprite = sprites.find((s) => s.id === id);
    setSprites((prev) =>
      prev.map((s) => (s.id === id ? { ...s, tags: nextTags } : s))
    );
    const updated = await updateSpriteMetadataInLibrary(id, { tags: nextTags });
    if (updated && Array.isArray(updated.tags)) {
      setSprites((prev) =>
        prev.map((s) => (s.id === id ? { ...s, tags: updated.tags } : s))
      );
    } else if (prevSprite) {
      setSprites((prev) =>
        prev.map((s) => (s.id === id ? { ...s, tags: prevSprite.tags || [] } : s))
      );
    }
  };

  // All unique tags sorted by usage frequency
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    sprites.forEach((sp) => {
      (sp.tags || []).forEach((t) => {
        counts.set(t, (counts.get(t) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [sprites]);

  const pinnedCount = useMemo(
    () => sprites.filter((s) => s.pinned).length,
    [sprites]
  );

  const filteredSprites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sprites.filter((sp) => {
      if (pinnedOnly && !sp.pinned) return false;
      const spSize = sp.size || sp.frames?.[0]?.length || 16;
      if (sizeFilter !== 'all' && spSize !== sizeFilter) return false;
      if (selectedTag && !(sp.tags || []).includes(selectedTag)) return false;
      if (q) {
        const nameMatch = (sp.name || '').toLowerCase().includes(q);
        const tagMatch = (sp.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!nameMatch && !tagMatch) return false;
      }
      return true;
    });
    // Pinned sprites always appear first, preserving order within each group
    return [
      ...list.filter((s) => s.pinned),
      ...list.filter((s) => !s.pinned),
    ];
  }, [sprites, searchQuery, sizeFilter, pinnedOnly, selectedTag]);

  const hasActiveFilter = Boolean(
    searchQuery.trim() || sizeFilter !== 'all' || pinnedOnly || selectedTag
  );

  const resetFilters = () => {
    setSearchQuery('');
    setSizeFilter('all');
    setPinnedOnly(false);
    setSelectedTag(null);
  };

  const handleDeleteSound = async (id?: string) => {
    if (!id) return;
    if (!confirm('このサウンドを保管庫から削除しますか？')) return;
    await deleteSoundFromLibrary(id);
    setSounds((prev) => prev.filter((s) => s.id !== id));
    onSoundDeleted?.(id);
  };

  const handleRenameSound = async (id: string, newName: string) => {
    const ok = await renameSoundInLibrary(id, newName);
    if (ok) {
      setSounds((prev) =>
        prev.map((s) => (s.id === id ? { ...s, name: newName } : s))
      );
      onSoundRenamed?.(id, newName);
    }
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
          <div className="space-y-4">
            {/* Search, Size, Favorite & Tag Filter Bar */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 shadow-lg space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Keyword search */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="名前・タグで検索..."
                    className="w-full pl-8 pr-7 py-1.5 bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                      title="検索をクリア"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Pinned-only toggle */}
                <button
                  type="button"
                  onClick={() => setPinnedOnly((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                    pinnedOnly
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-amber-300'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${pinnedOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
                  <span>ピン止め ({pinnedCount})</span>
                </button>

                {/* Size filter pills */}
                <div className="flex items-center bg-slate-950 border border-slate-800 p-0.5 rounded-lg">
                  {(['all', 8, 16, 32, 64] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSizeFilter(sz)}
                      className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
                        sizeFilter === sz
                          ? 'bg-cyan-500 text-slate-950 font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sz === 'all' ? 'ALL' : `${sz}×${sz}`}
                    </button>
                  ))}
                </div>

                {/* Result count & reset */}
                <div className="flex items-center gap-2 ml-auto text-[11px] text-slate-400 font-mono">
                  <span>
                    {filteredSprites.length} / {sprites.length} 件
                  </span>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
                    >
                      リセット
                    </button>
                  )}
                </div>
              </div>

              {/* Tag filter chips */}
              {allTags.length > 0 && (
                <div className="flex items-center flex-wrap gap-1.5 pt-2 border-t border-slate-800/80">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1 mr-1">
                    <Tag className="w-3 h-3" />
                    タグ:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${
                      selectedTag === null
                        ? 'bg-rose-500/20 border border-rose-400/60 text-rose-300'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    すべて
                  </button>
                  {allTags.map(({ tag, count }) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag((prev) => (prev === tag ? null : tag))}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${
                        selectedTag === tag
                          ? 'bg-cyan-500 text-slate-950 font-bold'
                          : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-cyan-500/50'
                      }`}
                    >
                      #{tag} <span className="opacity-60">({count})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredSprites.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center space-y-2">
                <div className="text-sm font-semibold text-slate-300">
                  条件に一致するスプライトがありません
                </div>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300"
                >
                  フィルタをリセット
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredSprites.map((sp) => (
                  <SpriteCard
                    key={sp.id}
                    sprite={sp}
                    suggestedTags={allTags.map((t) => t.tag)}
                    onLoad={() => onLoadSprite(sp)}
                    onRename={(newName) => sp.id && handleRenameSprite(sp.id, newName)}
                    onTogglePin={() => sp.id && handleTogglePinSprite(sp.id, !sp.pinned)}
                    onUpdateTags={(nextTags) => sp.id && handleUpdateSpriteTags(sp.id, nextTags)}
                    onSelectTagFilter={(tag) => setSelectedTag((prev) => (prev === tag ? null : tag))}
                    onDelete={() => handleDeleteSprite(sp.id)}
                  />
                ))}
              </div>
            )}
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
            <SoundCard
              key={snd.id}
              sound={snd}
              isPlaying={playingSoundId === snd.id}
              onPlay={() => handlePlaySound(snd)}
              onLoad={() => onLoadSound(snd)}
              onRename={(newName) => snd.id && handleRenameSound(snd.id, newName)}
              onDelete={() => handleDeleteSound(snd.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// --- Animated Thumbnail Card for Sprite ---
const SpriteCard: React.FC<{
  sprite: SpriteData;
  suggestedTags: string[];
  onLoad: () => void;
  onRename: (newName: string) => void;
  onTogglePin: () => void;
  onUpdateTags: (nextTags: string[]) => void;
  onSelectTagFilter: (tag: string) => void;
  onDelete: () => void;
}> = ({
  sprite,
  suggestedTags,
  onLoad,
  onRename,
  onTogglePin,
  onUpdateTags,
  onSelectTagFilter,
  onDelete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [frameIdx, setFrameIdx] = useState<number>(0);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [nameInput, setNameInput] = useState<string>(sprite.name || '');
  const [isAddingTag, setIsAddingTag] = useState<boolean>(false);
  const [tagInput, setTagInput] = useState<string>('');

  const tags = sprite.tags || [];
  const availableSuggestions = suggestedTags.filter((t) => !tags.includes(t)).slice(0, 6);

  const handleAddTag = (raw: string) => {
    const trimmed = raw.trim().replace(/^#+/, '').slice(0, 24);
    if (!trimmed) {
      setIsAddingTag(false);
      setTagInput('');
      return;
    }
    if (!tags.includes(trimmed)) {
      onUpdateTags([...tags, trimmed]);
    }
    setTagInput('');
    setIsAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onUpdateTags(tags.filter((t) => t !== tagToRemove));
  };

  useEffect(() => {
    setNameInput(sprite.name || '');
  }, [sprite.name]);

  const handleSaveRename = () => {
    const trimmed = nameInput.trim();
    if (trimmed && trimmed !== sprite.name) {
      onRename(trimmed);
    }
    setIsEditing(false);
  };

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
    const scale = size >= 64 ? 2 : size >= 32 ? 3 : 5;
    canvas.width = size * scale;
    canvas.height = size * scale;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const activePalette = sprite.palette && sprite.palette.length > 0 ? sprite.palette : PYXEL_PALETTE;
    const fData = sprite.frames?.[frameIdx] || [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const colIdx = fData[r]?.[c] ?? 0;
        if (colIdx !== 0) {
          ctx.fillStyle = activePalette[colIdx]?.hex || '#ffffff';
          ctx.fillRect(c * scale, r * scale, scale, scale);
        }
      }
    }
  }, [frameIdx, sprite]);

  return (
    <div
      className={`bg-slate-900 border rounded-xl p-4 shadow-lg flex flex-col justify-between transition-all group ${
        sprite.pinned
          ? 'border-amber-400/50 hover:border-amber-400'
          : 'border-slate-800 hover:border-rose-500/40'
      }`}
    >
      <div>
        {/* Card Header with Inline Rename & Pin */}
        <div className="flex items-center justify-between mb-2 min-h-[26px] gap-1">
          {isEditing ? (
            <div className="flex items-center gap-1 w-full mr-1">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveRename();
                  if (e.key === 'Escape') setIsEditing(false);
                }}
                autoFocus
                className="bg-slate-950 border border-rose-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none w-full font-medium"
              />
              <button
                onClick={handleSaveRename}
                className="p-1 text-emerald-400 hover:text-emerald-300"
                title="保存 (Enter)"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsEditing(false)}
                className="p-1 text-slate-400 hover:text-white"
                title="キャンセル (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div
              className="flex items-center gap-1.5 cursor-pointer group/title truncate mr-1"
              onClick={() => setIsEditing(true)}
              title="クリックして名前を変更"
            >
              <span className="font-bold text-xs text-slate-200 group-hover:text-rose-400 truncate max-w-[115px]">
                {sprite.name || 'Sprite'}
              </span>
              <Edit2 className="w-3 h-3 text-slate-500 group-hover/title:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
          )}

          {!isEditing && (
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] bg-slate-800 border border-slate-700 text-slate-300 px-1.5 py-0.5 rounded font-mono">
                {sprite.size || 16}×{sprite.size || 16}
              </span>
              <button
                type="button"
                onClick={onTogglePin}
                className={`p-1 rounded transition-colors ${
                  sprite.pinned
                    ? 'text-amber-400 hover:text-amber-300'
                    : 'text-slate-600 hover:text-amber-300'
                }`}
                title={sprite.pinned ? 'ピン止めを解除' : 'お気に入りピン止め（先頭固定）'}
              >
                <Star className={`w-3.5 h-3.5 ${sprite.pinned ? 'fill-amber-400' : ''}`} />
              </button>
            </div>
          )}
        </div>

        {/* Viewport */}
        <div className="relative p-3 bg-slate-950 border border-slate-800/80 rounded-lg flex items-center justify-center min-h-[100px] mb-2.5">
          <canvas ref={canvasRef} className="pixelated drop-shadow-md" />
        </div>

        {/* Inline Tags */}
        <div className="mb-3 space-y-1.5">
          <div className="flex items-center flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-[10px] text-cyan-300"
              >
                <button
                  type="button"
                  onClick={() => onSelectTagFilter(tag)}
                  className="hover:underline"
                  title={`#${tag} で絞り込み`}
                >
                  #{tag}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="text-cyan-400/60 hover:text-rose-400 ml-0.5"
                  title="タグを削除"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}

            {!isAddingTag && (
              <button
                type="button"
                onClick={() => setIsAddingTag(true)}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-950 border border-dashed border-slate-700 hover:border-cyan-500/50 text-[10px] text-slate-400 hover:text-cyan-300 transition-colors"
                title="タグを追加"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>タグ</span>
              </button>
            )}
          </div>

          {isAddingTag && (
            <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-lg p-1.5">
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTag(tagInput);
                    if (e.key === 'Escape') {
                      setIsAddingTag(false);
                      setTagInput('');
                    }
                  }}
                  placeholder="例: ゾンビ, ロボ"
                  autoFocus
                  className="flex-1 bg-slate-900 border border-cyan-500/50 rounded px-1.5 py-0.5 text-[11px] text-white focus:outline-none min-w-0"
                />
                <button
                  type="button"
                  onClick={() => handleAddTag(tagInput)}
                  className="p-0.5 text-emerald-400 hover:text-emerald-300"
                  title="追加 (Enter)"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingTag(false);
                    setTagInput('');
                  }}
                  className="p-0.5 text-slate-400 hover:text-white"
                  title="閉じる"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {availableSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {availableSuggestions.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => handleAddTag(sug)}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-cyan-500/20 text-[10px] text-slate-300 hover:text-cyan-200"
                    >
                      +{sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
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
            onClick={() => {
              const s = sprite.size || 16;
              const scale = Math.max(1, Math.round(512 / s));
              downloadAvatarPng(sprite, scale, true, 0);
            }}
            className="p-1.5 text-slate-400 hover:text-emerald-400 rounded hover:bg-slate-800 transition-colors"
            title="1枚PNGダウンロード (512px 透過)"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              const s = sprite.size || 16;
              const scale = s >= 64 ? 4 : s >= 32 ? 6 : 8;
              downloadGif(sprite, scale, 8, true);
            }}
            className="p-1.5 text-slate-400 hover:text-purple-400 rounded hover:bg-slate-800 transition-colors"
            title="透過アニメーションGIFダウンロード"
          >
            <ImageIcon className="w-4 h-4" />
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

// --- Sound Card with Inline Rename ---
const SoundCard: React.FC<{
  sound: SoundData;
  isPlaying: boolean;
  onPlay: () => void;
  onLoad: () => void;
  onRename: (newName: string) => void;
  onDelete: () => void;
}> = ({ sound, isPlaying, onPlay, onLoad, onRename, onDelete }) => {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [nameInput, setNameInput] = useState<string>(sound.name || '');

  useEffect(() => {
    setNameInput(sound.name || '');
  }, [sound.name]);

  const handleSaveRename = () => {
    const trimmed = nameInput.trim();
    if (trimmed && trimmed !== sound.name) {
      onRename(trimmed);
    }
    setIsEditing(false);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 hover:border-amber-500/40 rounded-xl p-4 shadow-lg flex flex-col justify-between transition-all group">
      <div>
        <div className="flex items-center justify-between mb-2 min-h-[26px]">
          {isEditing ? (
            <div className="flex items-center gap-1 w-full mr-1">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveRename();
                  if (e.key === 'Escape') setIsEditing(false);
                }}
                autoFocus
                className="bg-slate-950 border border-amber-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none w-full font-medium"
              />
              <button
                onClick={handleSaveRename}
                className="p-1 text-emerald-400 hover:text-emerald-300"
                title="保存 (Enter)"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsEditing(false)}
                className="p-1 text-slate-400 hover:text-white"
                title="キャンセル (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div
              className="flex items-center gap-1.5 cursor-pointer group/title truncate mr-2"
              onClick={() => setIsEditing(true)}
              title="クリックして名前を変更"
            >
              <span className="font-bold text-xs text-slate-200 group-hover:text-amber-300 truncate max-w-[130px]">
                {sound.name || 'PSG Sound'}
              </span>
              <Edit2 className="w-3 h-3 text-slate-500 group-hover/title:text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
          )}

          {!isEditing && (
            <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-300 px-1.5 py-0.5 rounded font-mono shrink-0">
              {sound.preset || 'sfx'}
            </span>
          )}
        </div>

        <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800/80 mb-3 space-y-1">
          <div className="text-[11px] font-mono text-amber-300 truncate">
            Notes: {sound.notes}
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Speed: {sound.speed} | Tones: {sound.tones}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
        <button
          onClick={onPlay}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            isPlaying
              ? 'bg-amber-400 text-slate-950 scale-105'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>再生</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            onClick={onLoad}
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
            title="エディタに読み込む"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => downloadWav(sound)}
            className="p-1.5 text-slate-400 hover:text-cyan-400 rounded hover:bg-slate-800 transition-colors"
            title="WAVダウンロード"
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
