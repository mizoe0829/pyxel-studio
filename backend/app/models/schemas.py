from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class SpriteGenerateRequest(BaseModel):
    prompt: Optional[str] = Field(None, description="Natural language prompt steering (e.g. '炎のモンスター', '青いスライム')")
    size: int = Field(16, ge=8, le=64, description="Sprite size (8, 16, or 32)")
    archetype: str = Field("character", description="Archetype: character, monster, item, tile")
    theme: str = Field("default", description="Color theme: default, fire, water, forest, dark, gold, cyber")
    symmetry: float = Field(0.9, ge=0.0, le=1.0, description="Symmetry ratio (1.0 = perfectly symmetric)")
    density: float = Field(0.5, ge=0.1, le=0.9, description="Pixel fill density")
    has_outline: bool = Field(True, description="Whether to generate dark outline")
    seed: Optional[int] = Field(None, description="Random seed for deterministic generation")
    generate_animation: bool = Field(True, description="Generate 4-frame walk/idle animation")
    model_mode: Optional[str] = Field("offline", description="Local procedural generation mode")

class SpriteData(BaseModel):
    name: str = "sprite_0"
    width: int = 16
    height: int = 16
    frames: List[List[List[int]]] = Field(..., description="List of 2D grids (frame index -> row -> col color index)")
    palette: Optional[List[Dict[str, Any]]] = Field(None, description="Optional custom RGB palette list")
    pyxel_image_code: str = Field("", description="pyxel.image(0).set(...) Python code snippet")
    engine: Optional[str] = Field("local-procedural", description="Engine used to craft the sprite")
    message: Optional[str] = Field(None, description="Informational message")

class SoundGenerateRequest(BaseModel):
    preset: str = Field("jump", description="Preset: jump, laser, explosion, coin, powerup, hit, blip, random")
    prompt: Optional[str] = Field(None, description="Natural language prompt steering")
    speed: Optional[int] = Field(None, ge=1, le=60, description="Playback speed")
    seed: Optional[int] = Field(None, description="Random seed")

class SoundData(BaseModel):
    name: str = "sound_0"
    notes: str = Field(..., description="MML notes, e.g., 'c2e2g2c3'")
    tones: str = Field(..., description="Tones: s (square), t (triangle), n (noise)")
    volumes: str = Field(..., description="Volume levels 0-7, e.g., '76543210'")
    effects: str = Field(..., description="Effects: n (none), s (slide), v (vibrato), f (fade-out)")
    speed: int = Field(5, description="Frame duration per note")
    pyxel_code: str = Field("", description="Full Python pyxel sound code snippet")

class PyxresExportRequest(BaseModel):
    sprite: Optional[SpriteData] = None
    sound: Optional[SoundData] = None
    project_name: str = Field("pyxel_assets", description="Project filename without extension")

class ExportPngRequest(BaseModel):
    sprite: SpriteData
    scale: int = Field(4, ge=1, le=64, description="Upscale multiplier (up to 64x for 1024x1024 / 512x512 avatars)")
    transparent_bg: bool = Field(True, description="Whether color 0 is transparent")
    frame_index: Optional[int] = Field(None, description="Specific frame index for single avatar, or None for all frames")
    bg_color: Optional[str] = Field(None, description="Optional solid hex background (e.g. '#0f172a') when transparent_bg is false")
    fps: int = Field(8, ge=1, le=30, description="Frames per second for animated GIF export")

class ExportWavRequest(BaseModel):
    sound: SoundData
    sample_rate: int = Field(44100, description="Audio sample rate")

class MlEditPairRequest(BaseModel):
    before_grid: List[List[int]]
    after_grid: List[List[int]]
    palette: Optional[List[Dict[str, Any]]] = None
    sprite_name: str = "sprite"

class MlPolishRequest(BaseModel):
    grid: List[List[int]]
    palette: Optional[List[Dict[str, Any]]] = None
    confidence: float = Field(0.72, ge=0.4, le=0.98)
    enable_erase: bool = True
    enable_snap: bool = True
    enable_outline: bool = False

class MlRejectedPixel(BaseModel):
    x: int
    y: int
    action: Optional[str] = None

class MlFeedbackRequest(BaseModel):
    grid: List[List[int]]
    rejected_pixels: List[MlRejectedPixel] = Field(default_factory=list)
    added_erase_pixels: List[MlRejectedPixel] = Field(default_factory=list)
    added_snap_pixels: List[MlRejectedPixel] = Field(default_factory=list)
    after_grid: Optional[List[List[int]]] = None
    palette: Optional[List[Dict[str, Any]]] = None
    sprite_name: str = "sprite"
    retrain: bool = False

class MlIdleAnimateRequest(BaseModel):
    grid: List[List[int]]
    style: str = Field("breathe", description="Animation style: breathe | bounce")

class MlAutoShadeRequest(BaseModel):
    grid: List[List[int]]
    palette: Optional[List[Dict[str, Any]]] = None
    light_dir: str = Field("top-left", description="Light direction: top-left | top | top-right | left | right")
    strength: float = Field(0.65, ge=0.2, le=1.0)
