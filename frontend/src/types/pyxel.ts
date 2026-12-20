export interface PaletteColor {
  index: number;
  hex: string;
  name: string;
  rgb: [number, number, number];
}

export type SpriteArchetype = 'character' | 'monster' | 'item' | 'tile';
export type SpriteTheme = 'classic' | 'fire' | 'ice' | 'dungeon' | 'forest' | 'cyber';

export interface SpriteGenerateRequest {
  archetype?: string;
  theme?: string;
  size?: number;
  seed?: number;
  prompt?: string;
  symmetry?: number | boolean;
  density?: number;
  generate_animation?: boolean;
  model_mode?: 'fast' | 'masterpiece' | 'offline';
}

export interface SpriteData {
  id?: string;
  name: string;
  archetype?: string;
  theme?: string;
  width: number;
  height: number;
  size: number;
  frames: number[][][]; // [frameIdx][row][col] -> color index 0..15
  palette?: PaletteColor[];
  pyxel_image_code?: string;
  code_snippet?: string;
  engine?: string;
  message?: string;
  tags?: string[];
  pinned?: boolean;
  created_at?: string;
}

export type SoundPreset = 'jump' | 'laser' | 'explosion' | 'coin' | 'powerup' | 'hit' | 'blip' | 'random';

export interface SoundGenerateRequest {
  preset: string;
  seed?: number;
  prompt?: string;
  speed?: number;
}

export interface SoundData {
  id?: string;
  name: string;
  preset?: string;
  notes: string;
  tones: string;
  volumes: string;
  effects: string;
  speed: number;
  wav_base64?: string;
  pyxel_code?: string;
  code_snippet?: string;
}

export interface ExportSettings {
  scale: 1 | 2 | 4 | 8;
  transparent_bg: boolean;
  fps: number;
}
