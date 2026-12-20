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

def _format_compact_json(data: Dict[str, Any]) -> str:
    """
    Pretty-print library metadata while keeping pixel rows and palette entries compact
    (1 line per pixel row / palette color). Reduces file size & line count by ~95%+.
    """
    lines: List[str] = ["{"]

    def _dump_sprite(sp: Dict[str, Any], indent: str) -> str:
        inner = indent + "  "
        fields: List[str] = []
        for k, v in sp.items():
            key_json = json.dumps(k, ensure_ascii=False)
            if k == "frames" and isinstance(v, list):
                frame_blocks: List[str] = []
                for frame in v:
                    if isinstance(frame, list):
                        row_lines = [
                            inner + "    " + json.dumps(row, separators=(",", ":"), ensure_ascii=False)
                            for row in frame
                        ]
                        frame_blocks.append(inner + "  [\n" + ",\n".join(row_lines) + "\n" + inner + "  ]")
                    else:
                        frame_blocks.append(inner + "  " + json.dumps(frame, separators=(",", ":"), ensure_ascii=False))
                fields.append(f"{inner}{key_json}: [\n" + ",\n".join(frame_blocks) + f"\n{inner}]")
            elif k == "palette" and isinstance(v, list):
                pal_lines = [
                    inner + "  " + json.dumps(c, separators=(",", ":"), ensure_ascii=False)
                    for c in v
                ]
                fields.append(f"{inner}{key_json}: [\n" + ",\n".join(pal_lines) + f"\n{inner}]")
            else:
                fields.append(f"{inner}{key_json}: {json.dumps(v, ensure_ascii=False)}")
        return f"{indent}{{\n" + ",\n".join(fields) + f"\n{indent}}}"

    sprites = data.get("sprites", [])
    sounds = data.get("sounds", [])

    if sprites:
        sp_blocks = [_dump_sprite(sp, "    ") for sp in sprites]
        lines.append('  "sprites": [\n' + ",\n".join(sp_blocks) + "\n  ],")
    else:
        lines.append('  "sprites": [],')

    if sounds:
        snd_blocks = [
            "    " + json.dumps(snd, separators=(",", ":"), ensure_ascii=False)
            for snd in sounds
        ]
        lines.append('  "sounds": [\n' + ",\n".join(snd_blocks) + "\n  ]")
    else:
        lines.append('  "sounds": []')

    lines.append("}\n")
    return "\n".join(lines)

def save_library(data: Dict[str, Any]):
    ensure_storage()
    formatted = _format_compact_json(data)
    tmp_path = LIBRARY_FILE + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        f.write(formatted)
    os.replace(tmp_path, LIBRARY_FILE)

# --- Sprites ---
def get_saved_sprites() -> List[Dict[str, Any]]:
    lib = load_library()
    return lib.get("sprites", [])

def save_sprite_to_library(sprite: Dict[str, Any]) -> Dict[str, Any]:
    lib = load_library()
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    incoming_id = sprite.get("id")

    # Overwrite in place if an existing entry matches incoming_id
    if incoming_id:
        for idx, existing in enumerate(lib["sprites"]):
            if existing.get("id") == incoming_id:
                incoming_name = (sprite.get("name") or "").strip()
                existing_name = (existing.get("name") or "").strip()
                preserve_name = bool(sprite.get("preserve_existing_name"))
                final_name = (
                    existing_name
                    if (preserve_name and existing_name) or not incoming_name
                    else incoming_name
                ) or "sprite"
                updated_item = {
                    **existing,
                    "id": incoming_id,
                    "name": final_name,
                    "archetype": sprite.get("archetype", existing.get("archetype", "character")),
                    "theme": sprite.get("theme", existing.get("theme", "classic")),
                    "size": sprite.get("size", len(sprite.get("frames", [[]])[0])),
                    "frames": sprite.get("frames", []),
                    "palette": sprite.get("palette"),
                    "pyxel_image_code": sprite.get("pyxel_image_code", existing.get("pyxel_image_code", "")),
                    "tags": _normalize_tags(sprite["tags"]) if "tags" in sprite and sprite["tags"] is not None else existing.get("tags", []),
                    "pinned": bool(sprite["pinned"]) if "pinned" in sprite and sprite["pinned"] is not None else bool(existing.get("pinned", False)),
                    "created_at": existing.get("created_at", now_str),
                    "updated_at": now_str,
                }
                lib["sprites"][idx] = updated_item
                save_library(lib)
                return updated_item

    # Otherwise create a new entry with a fresh unique ID
    item_id = f"sp_{uuid.uuid4().hex[:8]}"
    item = {
        "id": item_id,
        "name": sprite.get("name", "sprite"),
        "archetype": sprite.get("archetype", "character"),
        "theme": sprite.get("theme", "classic"),
        "size": sprite.get("size", len(sprite.get("frames", [[]])[0])),
        "frames": sprite.get("frames", []),
        "palette": sprite.get("palette"),
        "pyxel_image_code": sprite.get("pyxel_image_code", ""),
        "tags": _normalize_tags(sprite.get("tags") or []),
        "pinned": bool(sprite.get("pinned", False)),
        "created_at": now_str,
    }

    # Prepend as newest entry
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

def _normalize_tags(raw_tags: Any) -> List[str]:
    if not isinstance(raw_tags, list):
        return []
    seen = set()
    cleaned: List[str] = []
    for t in raw_tags:
        s = str(t).strip()[:24]
        if s and s not in seen:
            seen.add(s)
            cleaned.append(s)
        if len(cleaned) >= 12:
            break
    return cleaned

def update_sprite_metadata_in_library(
    item_id: str,
    name: Optional[str] = None,
    tags: Optional[List[str]] = None,
    pinned: Optional[bool] = None,
) -> Optional[Dict[str, Any]]:
    lib = load_library()
    for s in lib.get("sprites", []):
        if s.get("id") == item_id:
            if name is not None:
                s["name"] = name.strip()
            if tags is not None:
                s["tags"] = _normalize_tags(tags)
            if pinned is not None:
                s["pinned"] = bool(pinned)
            save_library(lib)
            return s
    return None

def rename_sprite_in_library(item_id: str, new_name: str) -> Optional[Dict[str, Any]]:
    return update_sprite_metadata_in_library(item_id, name=new_name)

# --- Sounds ---
def get_saved_sounds() -> List[Dict[str, Any]]:
    lib = load_library()
    return lib.get("sounds", [])

def save_sound_to_library(sound: Dict[str, Any]) -> Dict[str, Any]:
    lib = load_library()
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    incoming_id = sound.get("id")

    # Overwrite in place if an existing sound matches incoming_id
    if incoming_id:
        for idx, existing in enumerate(lib["sounds"]):
            if existing.get("id") == incoming_id:
                incoming_name = (sound.get("name") or "").strip()
                existing_name = (existing.get("name") or "").strip()
                preserve_name = bool(sound.get("preserve_existing_name"))
                final_name = (
                    existing_name
                    if (preserve_name and existing_name) or not incoming_name
                    else incoming_name
                ) or "sound"
                updated_item = {
                    **existing,
                    "id": incoming_id,
                    "name": final_name,
                    "preset": sound.get("preset", existing.get("preset", "sfx")),
                    "notes": sound.get("notes", ""),
                    "tones": sound.get("tones", ""),
                    "volumes": sound.get("volumes", ""),
                    "effects": sound.get("effects", ""),
                    "speed": sound.get("speed", 4),
                    "pyxel_code": sound.get("pyxel_code", existing.get("pyxel_code", "")),
                    "created_at": existing.get("created_at", now_str),
                    "updated_at": now_str,
                }
                lib["sounds"][idx] = updated_item
                save_library(lib)
                return updated_item

    item_id = f"snd_{uuid.uuid4().hex[:8]}"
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
        "created_at": now_str,
    }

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

def rename_sound_in_library(item_id: str, new_name: str) -> Optional[Dict[str, Any]]:
    lib = load_library()
    for s in lib.get("sounds", []):
        if s.get("id") == item_id:
            s["name"] = new_name.strip()
            save_library(lib)
            return s
    return None
