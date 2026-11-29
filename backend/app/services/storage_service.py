import os
import json
import uuid
import datetime
from typing import List, Dict, Any, Optional
from app.models.schemas import SpriteData, SoundData

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data"))
LIBRARY_FILE = os.path.join(DATA_DIR, "library.json")

def ensure_storage():
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(LIBRARY_FILE):
        initial = {
            "sprites": [],
            "sounds": []
        }
        with open(LIBRARY_FILE, "w", encoding="utf-8") as f:
            json.dump(initial, f, indent=2, ensure_ascii=False)

def load_library() -> Dict[str, Any]:
    ensure_storage()
    try:
        with open(LIBRARY_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {"sprites": [], "sounds": []}

def save_library(data: Dict[str, Any]):
    ensure_storage()
    with open(LIBRARY_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

# --- Sprites ---
def get_saved_sprites() -> List[Dict[str, Any]]:
    lib = load_library()
    return lib.get("sprites", [])

def save_sprite_to_library(sprite: Dict[str, Any]) -> Dict[str, Any]:
    lib = load_library()
    item_id = sprite.get("id") or str(uuid.uuid4())[:8]
    item = {
        "id": item_id,
        "name": sprite.get("name", "sprite"),
        "archetype": sprite.get("archetype", "character"),
        "theme": sprite.get("theme", "classic"),
        "size": sprite.get("size", len(sprite.get("frames", [[]])[0])),
        "frames": sprite.get("frames", []),
        "pyxel_image_code": sprite.get("pyxel_image_code", ""),
        "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
    }
    
    # Check if already exists, update if so, else prepend
    existing = False
    for i, s in enumerate(lib["sprites"]):
        if s.get("id") == item_id:
            lib["sprites"][i] = item
            existing = True
            break
    if not existing:
        lib["sprites"].insert(0, item)

    save_library(lib)
    return item

def delete_sprite_from_library(item_id: str) -> bool:
    lib = load_library()
    before = len(lib["sprites"])
    lib["sprites"] = [s for s in lib["sprites"] if s.get("id") != item_id]
    if len(lib["sprites"]) != before:
        save_library(lib)
        return True
    return False

# --- Sounds ---
def get_saved_sounds() -> List[Dict[str, Any]]:
    lib = load_library()
    return lib.get("sounds", [])

def save_sound_to_library(sound: Dict[str, Any]) -> Dict[str, Any]:
    lib = load_library()
    item_id = sound.get("id") or str(uuid.uuid4())[:8]
    item = {
        "id": item_id,
        "name": sound.get("name", "sound"),
        "preset": sound.get("preset", "sfx"),
        "notes": sound.get("notes", ""),
        "tones": sound.get("tones", ""),
        "volumes": sound.get("volumes", ""),
        "effects": sound.get("effects", ""),
        "speed": sound.get("speed", 4),
        "pyxel_code": sound.get("pyxel_code", ""),
        "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
    }
    
    existing = False
    for i, s in enumerate(lib["sounds"]):
        if s.get("id") == item_id:
            lib["sounds"][i] = item
            existing = True
            break
    if not existing:
        lib["sounds"].insert(0, item)

    save_library(lib)
    return item

def delete_sound_from_library(item_id: str) -> bool:
    lib = load_library()
    before = len(lib["sounds"])
    lib["sounds"] = [s for s in lib["sounds"] if s.get("id") != item_id]
    if len(lib["sounds"]) != before:
        save_library(lib)
        return True
    return False
