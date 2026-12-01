import io
import zipfile
from typing import Optional, List, Dict, Any, Tuple
from PIL import Image
from app.models.schemas import SpriteData, SoundData
from app.core.palette import get_rgb, PYXEL_PALETTE

def _resolve_rgb(col_idx: int, custom_palette: Optional[List[Dict[str, Any]]]) -> Tuple[int, int, int]:
    """Resolve pixel index to (R, G, B) using custom palette if provided, else official Pyxel 16."""
    if custom_palette and 0 <= col_idx < len(custom_palette):
        entry = custom_palette[col_idx]
        if isinstance(entry, dict):
            rgb = entry.get("rgb")
            if isinstance(rgb, (list, tuple)) and len(rgb) == 3:
                return (int(rgb[0]), int(rgb[1]), int(rgb[2]))
            hex_c = str(entry.get("hex", "")).lstrip("#")
            if len(hex_c) == 6:
                try:
                    return (int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16))
                except ValueError:
                    pass
    return get_rgb(col_idx)

def _to_pyxel_index(col_idx: int, custom_palette: Optional[List[Dict[str, Any]]]) -> int:
    """Safely map any custom/RGB index into official Pyxel 0..15 index for .pyxres / main.py."""
    if col_idx == 0:
        return 0
    if not custom_palette and 0 <= col_idx <= 15:
        return col_idx
    r, g, b = _resolve_rgb(col_idx, custom_palette)
    best_idx = 1
    best_dist = float("inf")
    for p in PYXEL_PALETTE:
        idx = p["index"]
        if idx == 0:
            continue
        pr, pg, pb = p["rgb"]
        dist = 0.299 * (r - pr) ** 2 + 0.587 * (g - pg) ** 2 + 0.114 * (b - pb) ** 2
        if dist < best_dist:
            best_dist = dist
            best_idx = idx
    return best_idx

def generate_pyxel_resource_zip(sprite: Optional[SpriteData], sound: Optional[SoundData]) -> bytes:
    """
    Creates a valid Pyxel .pyxres ZIP package.
    Can be loaded directly in Pyxel via pyxel.load('filename.pyxres').
    """
    zip_buffer = io.BytesIO()

    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        # 1. Pyxel version identifier
        zf.writestr("pyxel_resource/version", "2.0.0\n")

        # 2. Image Bank 0 (256x256 pixel grid, hex lines)
        if sprite:
            bank_h = 256
            bank_w = 256
            # Initialize 256x256 zeros
            bank_grid = [["0" for _ in range(bank_w)] for _ in range(bank_h)]
            custom_pal = getattr(sprite, "palette", None)

            # Place frames horizontally at y = 0
            for f_idx, frame in enumerate(sprite.frames):
                x_start = f_idx * sprite.width
                if x_start + sprite.width > bank_w:
                    break
                for r_idx, row in enumerate(frame):
                    if r_idx >= bank_h:
                        break
                    for c_idx, col_val in enumerate(row):
                        mapped = _to_pyxel_index(col_val, custom_pal)
                        bank_grid[r_idx][x_start + c_idx] = f"{mapped:x}"

            # Convert to text lines
            image_lines = ["".join(row) for row in bank_grid]
            image_text = "\n".join(image_lines) + "\n"
            zf.writestr("pyxel_resource/image0", image_text)

        # 3. Sound Bank 0
        if sound:
            sound_lines = [
                f"{sound.notes}",
                f"{sound.tones}",
                f"{sound.volumes}",
                f"{sound.effects}",
                f"{sound.speed}"
            ]
            sound_text = "\n".join(sound_lines) + "\n"
            zf.writestr("pyxel_resource/sound0", sound_text)

    return zip_buffer.getvalue()

def generate_png_spritesheet(
    sprite: SpriteData,
    scale: int = 4,
    transparent_bg: bool = True,
    frame_index: Optional[int] = None,
    bg_color: Optional[str] = None
) -> bytes:
    """Generates PNG spritesheet or single frame with pixel-perfect upscale"""
    target_frames = [sprite.frames[frame_index]] if frame_index is not None and 0 <= frame_index < len(sprite.frames) else sprite.frames
    num_frames = len(target_frames)

    total_w = sprite.width * num_frames
    total_h = sprite.height
    custom_pal = getattr(sprite, "palette", None)

    # Parse solid background color if provided and not transparent
    default_bg = (0, 0, 0, 0)
    if not transparent_bg and bg_color:
        try:
            hex_c = bg_color.lstrip('#')
            if len(hex_c) == 6:
                default_bg = (int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16), 255)
        except Exception:
            default_bg = (15, 23, 42, 255) # Fallback slate-900

    # Create base image at 1x resolution
    img = Image.new("RGBA", (total_w, total_h), default_bg)
    pixels = img.load()

    for f_idx, frame in enumerate(target_frames):
        x_offset = f_idx * sprite.width
        for y, row in enumerate(frame):
            for x, col_idx in enumerate(row):
                if transparent_bg and col_idx == 0:
                    pixels[x_offset + x, y] = (0, 0, 0, 0)
                elif not transparent_bg and col_idx == 0:
                    pixels[x_offset + x, y] = default_bg
                else:
                    r, g, b = _resolve_rgb(col_idx, custom_pal)
                    pixels[x_offset + x, y] = (r, g, b, 255)

    # Pixel-perfect Nearest-Neighbor upscale
    if scale > 1:
        img = img.resize((total_w * scale, total_h * scale), Image.NEAREST)

    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()

def generate_animated_gif(
    sprite: SpriteData,
    scale: int = 8,
    transparent_bg: bool = False,
    frame_duration_ms: int = 125,
    bg_color: Optional[str] = None
) -> bytes:
    """Generates an animated GIF looping through all sprite frames with true transparency support"""
    images = []
    custom_pal = getattr(sprite, "palette", None)

    solid_bg = (15, 23, 42, 255)
    if not transparent_bg and bg_color:
        try:
            hex_c = bg_color.lstrip("#")
            if len(hex_c) == 6:
                solid_bg = (int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16), 255)
        except Exception:
            solid_bg = (15, 23, 42, 255)

    for frame in sprite.frames:
        base_fill = (0, 0, 0, 0) if transparent_bg else solid_bg
        frame_img = Image.new("RGBA", (sprite.width, sprite.height), base_fill)
        pixels = frame_img.load()
        for y, row in enumerate(frame):
            for x, col_idx in enumerate(row):
                if col_idx == 0:
                    pixels[x, y] = (0, 0, 0, 0) if transparent_bg else solid_bg
                else:
                    r, g, b = _resolve_rgb(col_idx, custom_pal)
                    pixels[x, y] = (r, g, b, 255)

        upscaled = frame_img.resize((sprite.width * scale, sprite.height * scale), Image.NEAREST)

        if transparent_bg:
            # Convert RGBA -> Palette image with reserved index 255 for clean transparency
            alpha = upscaled.getchannel("A")
            rgb_img = upscaled.convert("RGB")
            p_img = rgb_img.quantize(colors=255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
            # Mark transparent pixels as palette index 255
            mask = Image.eval(alpha, lambda a: 255 if a <= 128 else 0)
            p_img.paste(255, mask)
            p_img.info["transparency"] = 255
            images.append(p_img)
        else:
            images.append(upscaled.convert("RGB").quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE))

    if not images:
        return b""

    out = io.BytesIO()
    save_kwargs: Dict[str, Any] = {
        "format": "GIF",
        "save_all": True,
        "append_images": images[1:],
        "duration": frame_duration_ms,
        "loop": 0,
        "disposal": 2,
    }
    if transparent_bg:
        save_kwargs["transparency"] = 255

    images[0].save(out, **save_kwargs)
    return out.getvalue()

def generate_python_runner_script(sprite: Optional[SpriteData], sound: Optional[SoundData]) -> str:
    """Generates a standalone, runnable Pyxel game script with the generated assets"""
    script_lines = [
        "# Pyxel Studio Generated Standalone Script",
        "# Run with: python main.py or pyxel run main.py",
        "import pyxel",
        "",
        "class PyxelStudioApp:",
        "    def __init__(self):",
        "        pyxel.init(160, 120, title='Pyxel Studio Preview', fps=30)",
        ""
    ]

    # Sprite embedding
    if sprite:
        custom_pal = getattr(sprite, "palette", None)
        script_lines.append("        # Setup Image Bank 0 (Sprite Frames)")
        for f_idx, frame in enumerate(sprite.frames):
            x_offset = f_idx * sprite.width
            row_strs = [f'"{ "".join(f"{_to_pyxel_index(c, custom_pal):x}" for c in row) }"' for row in frame]
            script_lines.append(f"        pyxel.image(0).set({x_offset}, 0, [")
            for r in row_strs:
                script_lines.append(f"            {r},")
            script_lines.append("        ])")
        script_lines.append("")

    # Sound embedding
    if sound:
        script_lines.append("        # Setup Sound Bank 0")
        script_lines.append(f"        pyxel.sound(0).set('{sound.notes}', '{sound.tones}', '{sound.volumes}', '{sound.effects}', {sound.speed})")
        script_lines.append("")

    # Update & Draw loop
    script_lines.extend([
        "        pyxel.run(self.update, self.draw)",
        "",
        "    def update(self):",
        "        if pyxel.btnp(pyxel.KEY_SPACE):",
        "            pyxel.play(0, 0)",
        "        if pyxel.btnp(pyxel.KEY_Q):",
        "            pyxel.quit()",
        "",
        "    def draw(self):",
        "        pyxel.cls(1) # Dark Blue background",
        "        pyxel.text(14, 10, 'PYXEL STUDIO ASSET PREVIEW', 7)",
        "        pyxel.text(14, 22, 'Press SPACE: Play Sound | Q: Quit', 6)",
        ""
    ])

    if sprite:
        num_frames = len(sprite.frames)
        w = sprite.width
        h = sprite.height
        script_lines.extend([
            f"        # Animated Sprite Display (Center)",
            f"        frame = (pyxel.frame_count // 4) % {num_frames}",
            f"        u = frame * {w}",
            f"        pyxel.blt(72, 50, 0, u, 0, {w}, {h}, 0)",
            f"        pyxel.text(64, 76, f'FRAME: {{frame}}', 10)",
            ""
        ])

    script_lines.extend([
        "if __name__ == '__main__':",
        "    PyxelStudioApp()",
        ""
    ])

    return "\n".join(script_lines)
