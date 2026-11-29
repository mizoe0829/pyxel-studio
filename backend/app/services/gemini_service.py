import json
import copy
import logging
import concurrent.futures
import re
from typing import Optional, Dict, Any, List
from app.core.config import settings

logger = logging.getLogger(__name__)

_client = None
_pixel_art_cache: Dict[str, List[List[int]]] = {}

def get_gemini_client():
    global _client
    if _client is None and settings.has_gemini_key:
        try:
            from google import genai
            _client = genai.Client(api_key=settings.GEMINI_API_KEY)
        except Exception as e:
            logger.warning(f"Failed to initialize Gemini client: {e}")
            _client = False
    return _client if _client is not False else None

def generate_pixel_art_with_gemini(prompt: str, size: int = 16, archetype: str = "character") -> Optional[List[List[int]]]:
    """
    Uses Gemini 3.8 Flash to generate an authentic 16-color retro pixel art grid (0-f hex characters)
    with professional retro game shading, silhouettes, highlights, and outlines.
    """
    cache_key = f"{size}_{archetype}_{prompt.strip().lower()}"
    if cache_key in _pixel_art_cache:
        logger.info(f"Returning cached Gemini pixel art for: {prompt}")
        return copy.deepcopy(_pixel_art_cache[cache_key])

    client = get_gemini_client()
    if not client:
        return None

    system_instruction = f"""You are a legendary 16-color pixel artist who created graphics for classic 16-bit retro games (Chrono Trigger, Minish Cap, Celeste, Shovel Knight, Mother 3) and Kitao's Pyxel engine.

You will produce an authentic, high-quality {size}x{size} pixel art sprite as a grid of 16-color indices in hexadecimal ('0' to 'f').

OFFICIAL PYXEL 16-COLOR PALETTE REFERENCE:
- '0': #000000 Transparent / Deep Shadow / Dark Outline
- '1': #1D2B53 Dark Blue (deep shadow, navy cloth, dungeon depth)
- '2': #7E2553 Dark Purple (shadow tone for reds, arcane aura)
- '3': #008751 Dark Green (foliage shadow, reptilian skin)
- '4': #AB5236 Brown (leather, boots, wood, skin shadow)
- '5': #5F574F Dark Gray (stone, chainmail, metal shadow)
- '6': #C2C3C7 Light Gray (polished steel, silver, blade)
- '7': #FFF1E8 White (specular gleam, eye sclera, shine)
- '8': #FF004D Red (crimson cape, glowing eyes, health, potion)
- '9': #FFA300 Orange (copper, fiery glow, leather midtone)
- 'a': #FFEC27 Yellow (gold trim, holy magic, buckle, star)
- 'b': #00E436 Green (slime, bright emerald, vines)
- 'c': #29ADFF Cyan (magic crystal, visor glow, ice, water)
- 'd': #83769C Indigo / Slate Blue (armor reflection, robe shadow)
- 'e': #FF77A8 Pink (cheek blush, magic spark, fairy wings)
- 'f': #FFCCAA Peach (skin tone, warm highlight)

PRO PIXEL ART DESIGN PRINCIPLES:
1. READABLE SILHOUETTE: Distinct iconic shape. Do not fill a plain box! Use distinct curves for headgear, shoulders, cape, weapons, wings, or horns.
2. LIGHT SOURCE & SHADING: Light comes from top-left.
   - Highlights (white '7', yellow 'a', light gray '6', peach 'f') on top/left edges.
   - Deep shadows ('1', '2', '4', '5') on bottom/right creases and under head/arms.
3. CONTRAST & OUTLINE: Use dark colors ('0', '1', '5') for clear readable silhouette boundaries against the transparent '0' background.
4. EYES: For human characters, use 2 distinct separated eyes (e.g. col 'f' skin bridge in between, '7' for white and '0' or '1' or 'c' for pupil), not fused together unless cyclops is explicitly requested.
5. STANDING POSE: Stable feet stance (spaced apart at bottom), lively presence.

OUTPUT FORMAT:
Return a JSON object containing a "grid" key which is an array of exactly {size} strings, each string containing exactly {size} hex characters (0-f).
Example for {size}x{size}:
{{
  "name": "short_snake_case_name",
  "archetype": "{archetype}",
  "grid": [
    "0000000000000000",
    "0000777777000000",
    ...
  ]
}}
"""

    user_prompt = f"Create a masterpiece 16-color retro Pyxel pixel art sprite ({size}x{size}) for: '{prompt}' (Archetype: {archetype}). Focus on exquisite shading, clear silhouette, and personality."

    def _call_gemini():
        for target_model in [settings.GEMINI_MODEL, "gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]:
            try:
                res = client.models.generate_content(
                    model=target_model,
                    contents=user_prompt,
                    config={
                        "system_instruction": system_instruction,
                        "response_mime_type": "application/json",
                        "temperature": 0.4,
                        "max_output_tokens": 500,
                    }
                )
                if res.text:
                    return res
            except Exception as ex:
                logger.warning(f"Model {target_model} attempt failed: {ex}")
                continue
        return None

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(_call_gemini)
            response = future.result(timeout=8.0) # Maximum 8 seconds timeout

        if not response.text:
            return None

        data = json.loads(response.text)
        grid_strs = data.get("grid", [])
        if len(grid_strs) != size:
            return None

        grid: List[List[int]] = []
        for row_str in grid_strs:
            if len(row_str) != size:
                # Pad or slice if slight mismatch
                row_str = (row_str + "0" * size)[:size]
            row_ints = [int(ch, 16) if ch in "0123456789abcdefABCDEF" else 0 for ch in row_str]
            grid.append(row_ints)

        _pixel_art_cache[cache_key] = copy.deepcopy(grid)
        if len(_pixel_art_cache) > 100:
            # Drop an older item
            _pixel_art_cache.pop(next(iter(_pixel_art_cache)))

        logger.info(f"Successfully generated Gemini pixel art for: {prompt}")
        return grid
    except Exception as e:
        logger.warning(f"Gemini pixel art generation failed: {e}")
        return None

def analyze_sprite_prompt_with_gemini(prompt: str) -> Optional[Dict[str, Any]]:
    """Analyzes prompt for high-level parameters"""
    client = get_gemini_client()
    if not client:
        return None

    system_instruction = (
        "You are an expert retro pixel art and Pyxel engine game asset designer. "
        "Analyze the user's natural language sprite request and output ONLY valid JSON.\n"
        "Allowed archetypes: 'character', 'monster', 'item', 'tile'\n"
        "Allowed themes: 'classic', 'fire', 'ice', 'dungeon', 'forest', 'cyber'\n"
        "Allowed sizes: 8 or 16\n"
        "Symmetry: 0.0 to 1.0 (float)\n"
        "Density: 0.3 to 0.9 (float)\n"
        "Subtype: knight, mage, rogue, slime, dragon, skeleton, sword, potion, chest, etc.\n"
        "Example JSON output:\n"
        "{\"archetype\": \"character\", \"theme\": \"cyber\", \"size\": 16, \"subtype\": \"ninja\", \"symmetry\": 0.9, \"density\": 0.65, \"is_cyclops\": false}"
    )

    try:
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=f"Analyze sprite request: {prompt}",
            config={
                "system_instruction": system_instruction,
                "response_mime_type": "application/json",
            }
        )
        if response.text:
            return json.loads(response.text)
    except Exception as e:
        logger.warning(f"Gemini sprite prompt analysis fallback: {e}")
        return None

def analyze_sound_prompt_with_gemini(prompt: str) -> Optional[Dict[str, Any]]:
    """Uses Gemini API to interpret natural language into Pyxel PSG sound parameters"""
    client = get_gemini_client()
    if not client:
        return None

    system_instruction = (
        "You are a retro PSG chip chiptune and sfxr sound designer for Kitao's Pyxel engine. "
        "Analyze the user's sound description and return ONLY valid JSON.\n"
        "Allowed presets: 'jump', 'laser', 'explosion', 'coin', 'powerup', 'hit', 'blip', 'random'\n"
        "Notes: space-separated string of notes (e.g. 'c3 e3 g3 c4')\n"
        "Tones: space-separated characters from s (square), t (triangle), n (noise), p (pulse)\n"
        "Volumes: space-separated 0-7 digits\n"
        "Effects: space-separated characters from n (none), s (slide), v (vibrato), f (fade)\n"
        "Speed: integer 1 to 20\n"
        "Example JSON output:\n"
        "{\"preset\": \"coin\", \"notes\": \"b2 e3\", \"tones\": \"s s\", \"volumes\": \"7 5\", \"effects\": \"n f\", \"speed\": 4}"
    )

    try:
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=f"Design retro PSG sound effect for: {prompt}",
            config={
                "system_instruction": system_instruction,
                "response_mime_type": "application/json",
            }
        )
        if response.text:
            return json.loads(response.text)
    except Exception as e:
        logger.warning(f"Gemini sound prompt analysis fallback: {e}")
        return None
