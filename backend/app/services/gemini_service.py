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
_executor = concurrent.futures.ThreadPoolExecutor(max_workers=4)

# Exemplary Masterpiece 16x16 Pixel Art (Flaming Sword Silver Knight)
FEW_SHOT_MASTERPIECE_EXAMPLE = {
    "name": "flame_sword_knight",
    "archetype": "character",
    "grid": [
        "000000000009a000",
        "0000880000089aa0",
        "00088775009aa900",
        "00887775000897a0",
        "00801cc50098a980",
        "0a706665609a7a80",
        "0a8876610098aa90",
        "0a878661009a7a90",
        "0a85066500aa7aa0",
        "00a0066710aa6a90",
        "00a006715006a800",
        "0082066156000000",
        "0082076565000000",
        "0080666565000000",
        "0005665565500000",
        "0001110111000000"
    ]
}

# Exemplary Masterpiece 32x32 Pixel Art (Intelligent Hardboiled Gorilla with Glasses & Cigarette)
# Demonstrates 32x32 headshot portrait mastery:
# 1. Sagittal crest & textured fur with dark gray ('5') and brown ('4')
# 2. Golden square eyeglasses ('a') with white specular lens highlights ('7') and dark pupils ('1')
# 3. Broad nostrils ('1') and smoking cigarette ('7' roll, '9'/'8' glowing red tip, drifting smoke '6'/'7')
# 4. Tailored hardboiled detective suit ('1' Navy), crisp collar ('7' White), and crimson tie ('8' Red)
FEW_SHOT_GORILLA_PORTRAIT_EXAMPLE = {
    "name": "intelligent_hardboiled_gorilla",
    "archetype": "character",
    "grid": [
        "00000000000000000000000000000000",
        "00000000000000000000000000000000",
        "00000000004554554554550000000000",
        "00000000545545545545545500000000",
        "00000055455455455455455455000000",
        "00004554554554554554554554550000",
        "00545545545545545545545545545500",
        "00000454545454555454545455400000",
        "00000454545454555454545455400000",
        "00000454545454555454545455400000",
        "00000454545454555454545455400000",
        "00000454545454555454545455400000",
        "00000000aaaaaaa00aaaaaaa00000000",
        "00000000a70000aaaa70000a00000000",
        "00000000a07011a00a07011a00000000",
        "00000000a00000a00a00000a00000000",
        "00000000aaaaaaa00aaaaaaa00000000",
        "00000000444444444444444400000000",
        "00000000444444444444444400000000",
        "00000000444411444411444400007000",
        "00000000555555555555555500006000",
        "00000000555555555555555500070000",
        "00000005444444444444444450060000",
        "00000005444111111111744450600000",
        "00000005444444444444477798000000",
        "00000005444444444444444450000000",
        "00000005444444444444444450000000",
        "00011111111117111171111111111000",
        "00011111111111788711111111111000",
        "00011111111111188111111111111000",
        "00011111111111188111111111111000",
        "00011111111111188111111111111000"
    ]
}

def select_exemplar(prompt: str, archetype: str, size: int) -> tuple[str, dict]:
    """Dynamically select the most relevant high-level exemplar, prioritizing live library sprites (self-learning)"""
    p = prompt.lower()
    # 1. Try loading matching sprite from library.json for dynamic self-learning
    try:
        import os
        lib_path = "/app/data/library.json"
        if os.path.exists(lib_path):
            with open(lib_path, "r", encoding="utf-8") as f:
                lib = json.load(f)
            sprites = lib.get("sprites", [])
            for sp in sprites:
                sp_name = sp.get("name", "").lower()
                sp_id = sp.get("id", "").lower()
                if any(w in p for w in ["gorilla", "ゴリラ"]):
                    if "gorilla" in sp_id or "ゴリラ" in sp_name:
                        frames = sp.get("frames", [])
                        if frames and len(frames[0]) == size:
                            hex_rows = ["".join(f"{c:x}" for c in row) for row in frames[0][:size]]
                            return (sp.get("name"), {
                                "name": sp.get("name"),
                                "archetype": sp.get("archetype", "character"),
                                "grid": hex_rows
                            })
    except Exception as e:
        logger.warning(f"Failed to load dynamic exemplar from library: {e}")

    # 2. Static fallbacks
    if any(w in p for w in ["gorilla", "ゴリラ", "glasses", "眼鏡", "メガネ", "smoke", "煙草", "タバコ", "detective", "探偵", "intel", "インテリ", "portrait", "face", "顔"]):
        return ("hardboiled intelligent silverback gorilla wearing glasses and smoking a cigarette in suit", FEW_SHOT_GORILLA_PORTRAIT_EXAMPLE)
    return ("flame sword knight with silver armor and glowing visor", FEW_SHOT_MASTERPIECE_EXAMPLE)

def parse_gemini_grid(data: Dict[str, Any], size: int = 16) -> Optional[List[List[int]]]:
    """Robust parser for Gemini JSON output handling string rows, nested lists, and custom legends"""
    grid_raw = data.get("grid", [])
    if not isinstance(grid_raw, list) or len(grid_raw) < size:
        return None

    # Check for custom legend mapping if model used custom letter keys
    legend = data.get("legend") or {}
    legend_color_map: Dict[str, int] = {}
    if isinstance(legend, dict):
        for k, v in legend.items():
            k_upper = str(k).strip().upper()
            v_lower = str(v).strip().lower()
            if any(w in v_lower for w in ["trans", "bg", "empty", "0"]):
                legend_color_map[k_upper] = 0
            elif any(w in v_lower for w in ["white", "gleam", "eye", "highlight", "7"]):
                legend_color_map[k_upper] = 7
            elif any(w in v_lower for w in ["yellow", "gold", "bright_yellow", "a"]):
                legend_color_map[k_upper] = 10
            elif any(w in v_lower for w in ["orange", "flame", "fire", "9"]):
                legend_color_map[k_upper] = 9
            elif any(w in v_lower for w in ["red", "crimson", "8"]):
                legend_color_map[k_upper] = 8
            elif any(w in v_lower for w in ["cyan", "blue", "visor", "c", "ice"]):
                legend_color_map[k_upper] = 12
            elif any(w in v_lower for w in ["silver", "steel", "light_gray", "6"]):
                legend_color_map[k_upper] = 6
            elif any(w in v_lower for w in ["dark_gray", "shadow", "5"]):
                legend_color_map[k_upper] = 5
            elif any(w in v_lower for w in ["navy", "dark_blue", "armor_blue", "1"]):
                legend_color_map[k_upper] = 1

    parsed_grid: List[List[int]] = []
    for row in grid_raw[:size]:
        row_ints: List[int] = []
        if isinstance(row, str):
            for ch in row[:size]:
                ch_up = ch.upper()
                if ch_up in legend_color_map:
                    row_ints.append(legend_color_map[ch_up])
                elif ch in "0123456789abcdefABCDEF":
                    row_ints.append(int(ch, 16))
                else:
                    row_ints.append(0)
        elif isinstance(row, list):
            for val in row[:size]:
                if isinstance(val, int) and 0 <= val <= 15:
                    row_ints.append(val)
                elif isinstance(val, str):
                    val_up = val.strip().upper()
                    if val_up in legend_color_map:
                        row_ints.append(legend_color_map[val_up])
                    elif len(val_up) == 1 and val_up in "0123456789ABCDEF":
                        row_ints.append(int(val_up, 16))
                    else:
                        row_ints.append(0)
                else:
                    row_ints.append(0)

        while len(row_ints) < size:
            row_ints.append(0)
        parsed_grid.append(row_ints[:size])

    return parsed_grid if len(parsed_grid) == size else None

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

def generate_pixel_art_with_gemini(
    prompt: str,
    size: int = 16,
    archetype: str = "character",
    model_mode: str = "masterpiece"
) -> Optional[tuple[List[List[int]], str, Optional[str]]]:
    """
    Uses Gemini API to generate an authentic 16-color retro pixel art grid (0-f hex characters)
    Returns: Optional[Tuple[grid, engine_name, status_message]]
    """
    if model_mode == "offline":
        return None

    cache_key = f"{size}_{archetype}_{model_mode}_{prompt.strip().lower()}"
    if cache_key in _pixel_art_cache:
        logger.info(f"Returning cached Gemini pixel art for: {prompt}")
        return (copy.deepcopy(_pixel_art_cache[cache_key]), "cache", None)

    client = get_gemini_client()
    if not client:
        return None

    exemplar_input, exemplar_data = select_exemplar(prompt, archetype, size)

    system_instruction = f"""You are a legendary 16-color pixel artist who created graphics for classic 16-bit retro games (Chrono Trigger, Minish Cap, Celeste, Shovel Knight, Mother 3) and Kitao's Pyxel engine.

You will produce an authentic, elite-quality {size}x{size} pixel art sprite as a grid of 16-color indices in hexadecimal ('0' to 'f').

OFFICIAL PYXEL 16-COLOR PALETTE REFERENCE:
- '0': #000000 Transparent background
- '1': #1D2B53 Dark Navy (deep shadow, navy cloth, dungeon depth)
- '2': #7E2553 Dark Purple (shadow tone for reds, arcane aura)
- '3': #008751 Dark Green (foliage shadow, reptilian skin)
- '4': #AB5236 Brown (leather, boots, wood, skin shadow)
- '5': #5F574F Dark Gray (stone, chainmail, metal shadow)
- '6': #C2C3C7 Light Gray (polished steel, silver, blade)
- '7': #FFF1E8 White (specular gleam, highlights, eye sclera)
- '8': #FF004D Red (crimson cape, glowing eyes, health, potion)
- '9': #FFA300 Orange (copper, fiery glow, flame gradient)
- 'a': #FFEC27 Yellow (gold trim, holy magic, fire core, star)
- 'b': #00E436 Green (slime, bright emerald, vines)
- 'c': #29ADFF Cyan (magic crystal, visor glow, ice, energy blade)
- 'd': #83769C Indigo / Slate Blue (armor reflection, robe shadow)
- 'e': #FF77A8 Pink (cheek blush, magic spark, fairy wings)
- 'f': #FFCCAA Peach (skin tone, warm highlight)

PRO PIXEL ART DESIGN PRINCIPLES:
1. DYNAMIC SILHOUETTE: Avoid plain rectangles or flat blocks! Add distinctive headgear, weapons, horns, wings, or capes.
2. PROFESSIONAL SHADING & HIGHLIGHTS:
   - Light source is top-left.
   - Use '7' White for crisp specular highlights on metal edges and glowing eyes.
   - Use '6'/'5'/'1' for 3-stage depth shading on metal, or 'a'/'9'/'8' for fire.
   - For elemental weapons/effects (fire, ice, lightning), build vibrant multi-color gradients.
3. CLEAR VISOR / EYES:
   - Visors: Use glowing 'c' Cyan with dark '1'/'5' frame.
   - Faces: Give separated eyes with 'f' skin bridge, not fused together unless cyclops is requested.
4. GROUNDED STANCE:
   - Legs spread naturally with grounded shadow ('1') at bottom row.
5. VERSATILE RPG ICONS & ITEMS (SWORDS, KEYS, POTIONS, CHESTS, RINGS):
   - For weapons (swords, daggers, staves), pose diagonally for dynamic silhouette with crisp specular edge shine ('7').
   - For potions/elixirs, render rounded glass flask highlights ('7', '6') with vibrant liquid and rising bubbles.
   - For gold artifacts (keys, chests, coins, crowns, rings), use rich golden luster ('a' Yellow, '9' Orange, '7' White shine).
   - Keep background fully clean and transparent ('0').
6. HEADSHOT PORTRAITS & PROPS (GORILLA, DETECTIVE, GLASSES, CIGARETTE):
   - For face/head portraits, fill the canvas with the character's head and upper torso (no tiny stick legs or detached limbs).
   - Eyeglasses: Render distinct frames with Gold ('a') or White ('7'), and specular reflections in lenses ('7').
   - Cigarette: Extend 3-4 white pixels ('7') diagonally down from mouth corner, tip with glowing orange/red ('9', '8'), and draw subtle drifting smoke ('6', '7').
   - Gorilla Anatomy: Broad sagittal crest (tall brow/skull), wide dark nostrils ('1'), thick jaw.

EXEMPLARY MASTERPIECE EXAMPLE:
Input: '{exemplar_input}'
Output:
{json.dumps(exemplar_data, indent=2)}

OUTPUT FORMAT:
Return a JSON object containing keys: 'name', 'archetype', and 'grid' (array of exactly {size} strings, each string containing exactly {size} hex characters '0'-'f').
"""

    user_prompt = f"Create a masterpiece 16-color retro Pyxel pixel art sprite ({size}x{size}) for: '{prompt}' (Archetype: {archetype}). Emulate the exemplary shading, glowing highlights, and dynamic silhouette demonstrated in the example."

    # Candidates prioritized for 3.8 Masterpiece
    if model_mode == "masterpiece":
        candidates = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]
    else:
        # Fast mode
        candidates = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]

    used_model_name = candidates[0]
    last_status_msg = None

    def _call_gemini():
        nonlocal used_model_name, last_status_msg
        import time

        for target_model in candidates:
            # Try up to 2 times for 503 high-demand temporary spikes
            for attempt in range(2):
                try:
                    max_toks = 8192 if size >= 64 else (2800 if size >= 32 else 700)
                    gen_config: Dict[str, Any] = {
                        "system_instruction": system_instruction,
                        "response_mime_type": "application/json",
                        "temperature": 0.35,
                        "max_output_tokens": max_toks,
                    }
                    if "3.8" in target_model:
                        gen_config["thinking_config"] = {"thinking_budget": 0}

                    # Use module-level executor to avoid blocking on context exit
                    future = _executor.submit(
                        client.models.generate_content,
                        model=target_model,
                        contents=user_prompt,
                        config=gen_config
                    )
                    # Wait max 45 seconds for full models, max 25 seconds for flash-lite in 64x64
                    call_timeout = 25.0 if "lite" in target_model else 45.0
                    res = future.result(timeout=call_timeout)

                    if res and res.text:
                        used_model_name = target_model
                        if target_model != candidates[0]:
                            last_status_msg = f"Gemini 3.8の上限/混雑に伴い、高性能AI（{target_model}）の神作画で生成しました！"
                        else:
                            last_status_msg = None
                        logger.info(f"Generated pixel art successfully using model: {target_model}")
                        return res
                except concurrent.futures.TimeoutError:
                    print(f"\n[PYXEL-CONSOLE] ⚠️ 【タイムアウト検知】{target_model} の応答が遅延したため次候補モデルへ移行します。\n", flush=True)
                    logger.warning(f"Model {target_model} timed out, switching to next candidate...")
                    break
                except Exception as ex:
                    err_str = str(ex)
                    if "503" in err_str and attempt == 0:
                        print(f"[PYXEL-CONSOLE] ⚠️ 【503 混雑検知】{target_model} が混雑スパイク中。1.5秒後に再試行行います...", flush=True)
                        logger.warning(f"Model {target_model} 503 high demand spike, retrying in 1.5s...")
                        time.sleep(1.5)
                        continue
                    elif "503" in err_str:
                        print(f"\n[PYXEL-CONSOLE] ⚠️ 【503 混雑】{target_model} 混雑のため次候補モデルへ移行します。\n", flush=True)
                        logger.warning(f"Model {target_model} 503 spike, switching to fallback...")
                        break
                    elif "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                        print(f"\n[PYXEL-CONSOLE] ⚠️ 【429 クォータ】{target_model} の枠上限のため、次候補モデルへ移行します。\n", flush=True)
                        logger.warning(f"Model {target_model} quota exhausted (429), switching to next model...")
                        break
                    elif "timeout" in err_str.lower():
                        print(f"\n[PYXEL-CONSOLE] ⚠️ 【タイムアウト】{target_model} の通信遅延のため次候補モデルへ移行します。\n", flush=True)
                        logger.warning(f"Model {target_model} timed out, switching to fallback...")
                        break
                    else:
                        print(f"[PYXEL-CONSOLE] ⚠️ 【APIエラー】{target_model}: {ex}", flush=True)
                        logger.warning(f"Model {target_model} attempt failed: {ex}")
                        break
        return None

    try:
        response = _call_gemini()
        if not response or not response.text:
            return None

        data = json.loads(response.text)
        grid = parse_gemini_grid(data, size)
        if not grid:
            return None

        _pixel_art_cache[cache_key] = copy.deepcopy(grid)
        if len(_pixel_art_cache) > 100:
            _pixel_art_cache.pop(next(iter(_pixel_art_cache)))

        logger.info(f"Successfully generated Gemini pixel art for: {prompt} with {used_model_name}")
        return (grid, used_model_name, last_status_msg)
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
            model="gemini-3.1-flash-lite",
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
            model="gemini-3.1-flash-lite",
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
