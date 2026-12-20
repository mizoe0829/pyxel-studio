import {
  PaletteColor,
  SpriteData,
  SpriteGenerateRequest,
  SoundData,
  SoundGenerateRequest
} from '../types/pyxel';

const API_BASE = '/api';

export async function fetchPalette(): Promise<PaletteColor[]> {
  const res = await fetch(`${API_BASE}/palette`);
  if (!res.ok) throw new Error('Failed to load palette');
  return res.json();
}

export async function generateSprite(req: SpriteGenerateRequest): Promise<SpriteData> {
  const payload = {
    prompt: req.prompt || null,
    size: req.size || 16,
    archetype: req.archetype || 'character',
    theme: req.theme || 'default',
    symmetry: typeof req.symmetry === 'boolean' ? (req.symmetry ? 0.9 : 0.0) : (req.symmetry ?? 0.9),
    density: req.density ?? 0.5,
    has_outline: true,
    seed: req.seed ?? null,
    generate_animation: req.generate_animation ?? true,
    model_mode: 'offline',
  };

  const res = await fetch(`${API_BASE}/sprite/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Failed to generate sprite: HTTP ${res.status}`);
  }

  const data = await res.json();
  return {
    id: undefined,
    name: data.name,
    width: data.width || 16,
    height: data.height || 16,
    size: data.width || 16,
    frames: data.frames,
    pyxel_image_code: data.pyxel_image_code,
    code_snippet: data.pyxel_image_code,
    engine: data.engine || 'local-procedural',
    message: data.message,
  };
}

export async function generateSound(req: SoundGenerateRequest): Promise<SoundData> {
  const payload = {
    preset: req.preset || 'coin',
    prompt: req.prompt || null,
    speed: req.speed || null,
    seed: req.seed || null,
  };

  const res = await fetch(`${API_BASE}/sound/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to generate sound');
  const data = await res.json();
  return {
    id: undefined,
    name: data.name,
    preset: req.preset,
    notes: data.notes,
    tones: data.tones,
    volumes: data.volumes,
    effects: data.effects,
    speed: data.speed,
    pyxel_code: data.pyxel_code,
    code_snippet: data.pyxel_code,
  };
}

// Download helper functions using Blob and automatic <a> click trigger
export async function downloadPng(sprite: SpriteData, scale: number = 4, transparent: boolean = true) {
  const payload = {
    sprite: {
      name: sprite.name || 'sprite_0',
      width: sprite.size || sprite.width || 16,
      height: sprite.size || sprite.height || 16,
      frames: sprite.frames,
      palette: sprite.palette || null,
      pyxel_image_code: sprite.code_snippet || sprite.pyxel_image_code || ''
    },
    scale: scale,
    transparent_bg: transparent,
    frame_index: null
  };

  const res = await fetch(`${API_BASE}/export/png`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to export PNG');
  const blob = await res.blob();
  triggerBlobDownload(blob, `${sanitizeFilename(sprite.name || 'sprite')}_sheet_x${scale}.png`);
}

function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || 'asset';
}

export async function fetchAvatarPngBlob(
  sprite: SpriteData,
  scale: number = 32,
  transparent: boolean = true,
  frameIndex: number = 0,
  bgColor?: string
): Promise<Blob> {
  const payload = {
    sprite: {
      name: sprite.name || 'avatar',
      width: sprite.size || sprite.width || 16,
      height: sprite.size || sprite.height || 16,
      frames: sprite.frames,
      palette: sprite.palette || null,
      pyxel_image_code: sprite.code_snippet || sprite.pyxel_image_code || ''
    },
    scale: scale,
    transparent_bg: transparent,
    frame_index: frameIndex,
    bg_color: bgColor || null
  };

  const res = await fetch(`${API_BASE}/export/png`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to export Avatar PNG');
  return res.blob();
}

export async function downloadAvatarPng(
  sprite: SpriteData,
  scale: number = 32,
  transparent: boolean = true,
  frameIndex: number = 0,
  bgColor?: string
) {
  const blob = await fetchAvatarPngBlob(sprite, scale, transparent, frameIndex, bgColor);
  const pixelDimension = (sprite.size || sprite.width || 16) * scale;
  triggerBlobDownload(blob, `${sanitizeFilename(sprite.name || 'avatar')}_${pixelDimension}x${pixelDimension}.png`);
}

export async function downloadGif(
  sprite: SpriteData,
  scale: number = 4,
  fps: number = 8,
  transparent: boolean = true,
  bgColor?: string
) {
  const payload = {
    sprite: {
      name: sprite.name || 'sprite_0',
      width: sprite.size || sprite.width || 16,
      height: sprite.size || sprite.height || 16,
      frames: sprite.frames,
      palette: sprite.palette || null,
      pyxel_image_code: sprite.code_snippet || sprite.pyxel_image_code || ''
    },
    scale: scale,
    transparent_bg: transparent,
    frame_index: null,
    bg_color: transparent ? null : (bgColor || '#0f172a'),
    fps: fps
  };

  const res = await fetch(`${API_BASE}/export/gif`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to export GIF');
  const blob = await res.blob();
  triggerBlobDownload(blob, `${sanitizeFilename(sprite.name || 'sprite')}_${fps}fps.gif`);
}

export async function downloadWav(sound: SoundData) {
  const payload = {
    sound: {
      name: sound.name || 'sound_0',
      notes: sound.notes,
      tones: sound.tones,
      volumes: sound.volumes,
      effects: sound.effects,
      speed: sound.speed,
      pyxel_code: sound.code_snippet || sound.pyxel_code || ''
    },
    sample_rate: 44100
  };

  const res = await fetch(`${API_BASE}/export/wav`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to export WAV');
  const blob = await res.blob();
  triggerBlobDownload(blob, `${sound.name || 'sound'}.wav`);
}

export async function downloadPyxres(sprite?: SpriteData | null, sound?: SoundData | null) {
  const payload = {
    sprite: sprite ? {
      name: sprite.name || 'sprite_0',
      width: sprite.size || sprite.width || 16,
      height: sprite.size || sprite.height || 16,
      frames: sprite.frames,
      palette: sprite.palette || null,
      pyxel_image_code: sprite.code_snippet || sprite.pyxel_image_code || ''
    } : null,
    sound: sound ? {
      name: sound.name || 'sound_0',
      notes: sound.notes,
      tones: sound.tones,
      volumes: sound.volumes,
      effects: sound.effects,
      speed: sound.speed,
      pyxel_code: sound.code_snippet || sound.pyxel_code || ''
    } : null,
    project_name: 'assets'
  };

  const res = await fetch(`${API_BASE}/export/pyxres`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to export .pyxres resource file');
  const blob = await res.blob();
  triggerBlobDownload(blob, 'assets.pyxres');
}

export async function downloadPythonRunner(sprite?: SpriteData | null, sound?: SoundData | null) {
  const payload = {
    sprite: sprite ? {
      name: sprite.name || 'sprite_0',
      width: sprite.size || sprite.width || 16,
      height: sprite.size || sprite.height || 16,
      frames: sprite.frames,
      palette: sprite.palette || null,
      pyxel_image_code: sprite.code_snippet || sprite.pyxel_image_code || ''
    } : null,
    sound: sound ? {
      name: sound.name || 'sound_0',
      notes: sound.notes,
      tones: sound.tones,
      volumes: sound.volumes,
      effects: sound.effects,
      speed: sound.speed,
      pyxel_code: sound.code_snippet || sound.pyxel_code || ''
    } : null,
    project_name: 'main'
  };

  const res = await fetch(`${API_BASE}/export/python`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to export Python script');
  const blob = await res.blob();
  triggerBlobDownload(blob, 'main.py');
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

// --- Library Storage API ---
export async function fetchSavedSprites(): Promise<SpriteData[]> {
  const res = await fetch(`${API_BASE}/library/sprites`);
  if (!res.ok) return [];
  const list = await res.json();
  return list.map((item: any) => ({
    id: item.id,
    name: item.name,
    archetype: item.archetype,
    theme: item.theme,
    size: item.size || (item.frames?.[0]?.length || 16),
    width: item.size || 16,
    height: item.size || 16,
    frames: item.frames,
    palette: item.palette || undefined,
    pyxel_image_code: item.pyxel_image_code,
    code_snippet: item.pyxel_image_code,
    tags: Array.isArray(item.tags) ? item.tags : [],
    pinned: Boolean(item.pinned),
    created_at: item.created_at,
  }));
}

export async function saveSpriteToLibrary(
  sprite: SpriteData,
  options?: { preserveExistingName?: boolean }
): Promise<SpriteData> {
  const payload = {
    id: sprite.id,
    name: sprite.name || 'sprite',
    preserve_existing_name: Boolean(options?.preserveExistingName),
    archetype: sprite.archetype || 'character',
    theme: sprite.theme || 'classic',
    size: sprite.size || 16,
    frames: sprite.frames,
    palette: sprite.palette || null,
    pyxel_image_code: sprite.pyxel_image_code || sprite.code_snippet || '',
  };
  const res = await fetch(`${API_BASE}/library/sprites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to save sprite to library');
  return res.json();
}

export async function deleteSpriteFromLibrary(itemId: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/library/sprites/${itemId}`, { method: 'DELETE' });
  return res.ok;
}

export async function renameSpriteInLibrary(itemId: string, newName: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/library/sprites/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName })
  });
  return res.ok;
}

export async function updateSpriteMetadataInLibrary(
  itemId: string,
  patch: { name?: string; tags?: string[]; pinned?: boolean }
): Promise<SpriteData | null> {
  const res = await fetch(`${API_BASE}/library/sprites/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  });
  if (!res.ok) return null;
  return res.json();
}

export async function fetchSavedSounds(): Promise<SoundData[]> {
  const res = await fetch(`${API_BASE}/library/sounds`);
  if (!res.ok) return [];
  const list = await res.json();
  return list.map((item: any) => ({
    id: item.id,
    name: item.name,
    preset: item.preset,
    notes: item.notes,
    tones: item.tones,
    volumes: item.volumes,
    effects: item.effects,
    speed: item.speed,
    pyxel_code: item.pyxel_code,
    code_snippet: item.pyxel_code,
    created_at: item.created_at,
  }));
}

export async function saveSoundToLibrary(
  sound: SoundData,
  options?: { preserveExistingName?: boolean }
): Promise<SoundData> {
  const payload = {
    id: sound.id,
    name: sound.name || 'sound',
    preserve_existing_name: Boolean(options?.preserveExistingName),
    preset: sound.preset || 'sfx',
    notes: sound.notes,
    tones: sound.tones,
    volumes: sound.volumes,
    effects: sound.effects,
    speed: sound.speed,
    pyxel_code: sound.code_snippet || sound.pyxel_code || '',
  };
  const res = await fetch(`${API_BASE}/library/sounds`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to save sound to library');
  return res.json();
}

export async function deleteSoundFromLibrary(itemId: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/library/sounds/${itemId}`, { method: 'DELETE' });
  return res.ok;
}

export async function renameSoundInLibrary(itemId: string, newName: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/library/sounds/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName })
  });
  return res.ok;
}

// --- Local Python Self-Learning ML API ---
export interface MlStatus {
  trained: boolean;
  model_version: number;
  validation_accuracy: number | null;
  validation_f1: number | null;
  user_pairs_count: number;
  feedback_count?: number;
  library_sprites_count: number;
  total_patches: number;
  trained_at: string | null;
  train_duration_ms: number;
  algorithm: string;
}

export interface MlPolishChange {
  x: number;
  y: number;
  action: 'erase' | 'snap' | 'outline';
  from_color: number;
  to_color: number;
  confidence: number;
}

export interface MlPolishResult {
  grid: number[][];
  erased_count: number;
  snapped_count: number;
  outlined_count: number;
  total_changed: number;
  model_version: number;
}

export interface MlPolishPreviewResult extends MlPolishResult {
  changes: MlPolishChange[];
}

export async function fetchMlStatus(): Promise<MlStatus> {
  const res = await fetch(`${API_BASE}/ml/status`);
  if (!res.ok) throw new Error('Failed to load ML status');
  return res.json();
}

export async function recordMlEditPair(
  beforeGrid: number[][],
  afterGrid: number[][],
  palette: PaletteColor[] | undefined,
  spriteName: string
): Promise<{ recorded: boolean; diff_pixels?: number; total_pairs: number }> {
  const res = await fetch(`${API_BASE}/ml/sample`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      before_grid: beforeGrid,
      after_grid: afterGrid,
      palette: palette || null,
      sprite_name: spriteName || 'sprite',
    }),
  });
  if (!res.ok) throw new Error('Failed to record ML edit pair');
  return res.json();
}

export async function trainMlModel(): Promise<MlStatus> {
  const res = await fetch(`${API_BASE}/ml/train`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to train ML model');
  }
  return res.json();
}

export async function applyMlPolish(
  grid: number[][],
  palette: PaletteColor[] | undefined,
  options: {
    confidence: number;
    enable_erase: boolean;
    enable_snap: boolean;
    enable_outline: boolean;
  }
): Promise<MlPolishResult> {
  const res = await fetch(`${API_BASE}/ml/polish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grid,
      palette: palette || null,
      ...options,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to apply ML polish');
  }
  return res.json();
}

export async function previewMlPolish(
  grid: number[][],
  palette: PaletteColor[] | undefined,
  options: {
    confidence: number;
    enable_erase: boolean;
    enable_snap: boolean;
    enable_outline: boolean;
  }
): Promise<MlPolishPreviewResult> {
  const res = await fetch(`${API_BASE}/ml/polish/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grid,
      palette: palette || null,
      ...options,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to preview ML polish');
  }
  return res.json();
}

export async function submitMlFeedback(payload: {
  grid: number[][];
  rejected_pixels: { x: number; y: number; action?: string }[];
  added_erase_pixels?: { x: number; y: number; action?: string }[];
  added_snap_pixels?: { x: number; y: number; action?: string }[];
  after_grid?: number[][];
  palette?: PaletteColor[];
  sprite_name?: string;
  retrain?: boolean;
}): Promise<{
  recorded_rejected: number;
  recorded_added_erase?: number;
  recorded_added_snap?: number;
  total_feedback: number;
  pair_recorded: boolean;
  ml_status: MlStatus;
}> {
  const res = await fetch(`${API_BASE}/ml/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      palette: payload.palette || null,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to submit ML feedback');
  }
  return res.json();
}

export async function generateIdleAnimation(
  grid: number[][],
  style: 'breathe' | 'bounce' = 'breathe'
): Promise<{ frames: number[][][]; style: string; changed_frames: number }> {
  const res = await fetch(`${API_BASE}/ml/animate/idle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grid, style }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to generate idle animation');
  }
  return res.json();
}

export async function applyAutoShading(
  grid: number[][],
  palette: PaletteColor[] | undefined,
  lightDir: 'top-left' | 'top' | 'top-right' | 'left' | 'right' = 'top-left',
  strength: number = 0.65
): Promise<{
  grid: number[][];
  highlighted_count: number;
  shaded_count: number;
  total_changed: number;
  light_dir: string;
}> {
  const res = await fetch(`${API_BASE}/ml/shade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grid,
      palette: palette || null,
      light_dir: lightDir,
      strength,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to apply auto shading');
  }
  return res.json();
}

