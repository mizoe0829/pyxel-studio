import io
import zipfile
from typing import Optional, List
from PIL import Image
from app.models.schemas import SpriteData, SoundData
from app.core.palette import get_rgb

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

            # Place frames horizontally at y = 0
            for f_idx, frame in enumerate(sprite.frames):
                x_start = f_idx * sprite.width
                if x_start + sprite.width > bank_w:
                    break
                for r_idx, row in enumerate(frame):
                    if r_idx >= bank_h:
                        break
                    for c_idx, col_val in enumerate(row):
                        bank_grid[r_idx][x_start + c_idx] = f"{col_val:x}"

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
                    r, g, b = get_rgb(col_idx)
                    pixels[x_offset + x, y] = (r, g, b, 255)

    # Pixel-perfect Nearest-Neighbor upscale
    if scale > 1:
        img = img.resize((total_w * scale, total_h * scale), Image.NEAREST)

    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()

def generate_animated_gif(sprite: SpriteData, scale: int = 8, transparent_bg: bool = False, frame_duration_ms: int = 150) -> bytes:
    """Generates an animated GIF looping through all sprite frames"""
    images = []

    for frame in sprite.frames:
        frame_img = Image.new("RGBA", (sprite.width, sprite.height), (0, 0, 0, 0))
        pixels = frame_img.load()
        for y, row in enumerate(frame):
            for x, col_idx in enumerate(row):
                if transparent_bg and col_idx == 0:
                    pixels[x, y] = (0, 0, 0, 0)
                else:
                    r, g, b = get_rgb(col_idx)
                    pixels[x, y] = (r, g, b, 255)

        # Scale up
        upscaled = frame_img.resize((sprite.width * scale, sprite.height * scale), Image.NEAREST)
        images.append(upscaled.convert("RGB"))

    if not images:
        return b""

    out = io.BytesIO()
    images[0].save(
        out,
        format="GIF",
        save_all=True,
        append_images=images[1:],
        duration=frame_duration_ms,
        loop=0
    )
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
        script_lines.append("        # Setup Image Bank 0 (Sprite Frames)")
        for f_idx, frame in enumerate(sprite.frames):
            x_offset = f_idx * sprite.width
            row_strs = [f'"{ "".join(f"{c:x}" for c in row) }"' for row in frame]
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
