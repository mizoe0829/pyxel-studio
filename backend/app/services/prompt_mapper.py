import re
import logging
from typing import Dict, Any
from app.models.schemas import SpriteGenerateRequest, SoundGenerateRequest

logger = logging.getLogger(__name__)

KEYWORD_MAP = {
    # Themes
    "炎": "fire", "火": "fire", "マグマ": "fire", "red": "fire", "flame": "fire",
    "水": "water", "氷": "water", "海": "water", "blue": "water", "ice": "water",
    "森": "forest", "木": "forest", "草": "forest", "green": "forest", "nature": "forest",
    "闇": "dark", "影": "dark", "悪魔": "dark", "shadow": "dark", "demon": "dark",
    "金": "gold", "宝": "gold", "光": "gold", "yellow": "gold", "holy": "gold",
    "サイバー": "cyber", "ロボ": "cyber", "メカ": "cyber", "neon": "cyber",

    # Archetypes
    "勇者": "character", "騎士": "character", "人間": "character", "hero": "character", "warrior": "character",
    "モンスター": "monster", "スライム": "monster", "ドラゴン": "monster", "怪獣": "monster", "boss": "monster",
    "剣": "item", "盾": "item", "薬": "item", "ポーション": "item", "アイテム": "item", "sword": "item", "shield": "item",
    "ブロック": "tile", "床": "tile", "壁": "tile", "ダンジョン": "tile", "wall": "tile", "floor": "tile",

    # Sound presets
    "ジャンプ": "jump", "跳ぶ": "jump", "jump": "jump",
    "レーザー": "laser", "ビーム": "laser", "laser": "laser", "beam": "laser",
    "爆発": "explosion", "ドカン": "explosion", "ボム": "explosion", "bomb": "explosion",
    "コイン": "coin", "チャリン": "coin", "お金": "coin", "coin": "coin",
    "パワーアップ": "powerup", "回復": "powerup", "レベルアップ": "powerup", "heal": "powerup",
    "ヒット": "hit", "ダメージ": "hit", "パンチ": "hit", "hit": "hit", "damage": "hit",
}

def steer_sprite_request(req: SpriteGenerateRequest) -> SpriteGenerateRequest:
    """Instant local heuristic mapping (0ms) - preserves character priority over held items"""
    if not req.prompt:
        return req

    p_lower = req.prompt.lower()
    
    # 1. Detect theme
    for kw, val in KEYWORD_MAP.items():
        if kw in p_lower and val in ["fire", "water", "forest", "dark", "gold", "cyber"]:
            req.theme = val
            break

    # 2. Detect archetype with priority: Character > Monster > Item > Tile
    # (e.g. "炎の剣を持つ騎士" is a Character wielding a sword, NOT an Item)
    char_kws = ["勇者", "騎士", "人間", "hero", "warrior", "knight", "mage", "wizard", "ninja", "忍者"]
    monster_kws = ["モンスター", "スライム", "ドラゴン", "怪獣", "boss", "slime", "dragon", "demon"]
    item_kws = ["剣", "盾", "薬", "ポーション", "アイテム", "sword", "shield", "potion"]
    tile_kws = ["ブロック", "床", "壁", "ダンジョン", "wall", "floor", "brick"]

    if any(k in p_lower for k in char_kws):
        req.archetype = "character"
    elif any(k in p_lower for k in monster_kws):
        req.archetype = "monster"
    elif any(k in p_lower for k in item_kws):
        req.archetype = "item"
    elif any(k in p_lower for k in tile_kws):
        req.archetype = "tile"

    return req

def steer_sound_request(req: SoundGenerateRequest) -> SoundGenerateRequest:
    """Refines SoundGenerateRequest using heuristic keyword map or AI if needed"""
    if not req.prompt:
        return req

    p_lower = req.prompt.lower()
    for kw, val in KEYWORD_MAP.items():
        if kw in p_lower:
            if val in ["jump", "laser", "explosion", "coin", "powerup", "hit"]:
                req.preset = val
                return req

    # Fallback to AI sound analysis only if keyword not matched
    try:
        from app.services.gemini_service import analyze_sound_prompt_with_gemini
        gemini_data = analyze_sound_prompt_with_gemini(req.prompt)
        if gemini_data:
            if "preset" in gemini_data and gemini_data["preset"] in ["jump", "laser", "explosion", "coin", "powerup", "hit", "blip", "random"]:
                req.preset = gemini_data["preset"]
            if "speed" in gemini_data and isinstance(gemini_data["speed"], int):
                req.speed = gemini_data["speed"]
    except Exception as e:
        logger.warning(f"Sound steer error: {e}")

    return req
