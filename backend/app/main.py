import os
import io
import asyncio
import re
import urllib.parse
from fastapi import FastAPI, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.core.palette import PYXEL_PALETTE
from app.models.schemas import (
    SpriteGenerateRequest, SpriteData,
    SoundGenerateRequest, SoundData,
    PyxresExportRequest, ExportPngRequest, ExportWavRequest,
    MlEditPairRequest, MlPolishRequest, MlFeedbackRequest,
    MlIdleAnimateRequest, MlAutoShadeRequest
)
from app.services.sprite_generator import generate_sprite
from app.services.sound_generator import generate_sound, synthesize_wav_bytes
from app.services.prompt_mapper import steer_sprite_request, steer_sound_request
from app.services.ml_polish_service import (
    get_ml_status,
    record_edit_pair,
    record_active_learning_feedback,
    train_polish_model,
    preview_auto_polish,
    apply_auto_polish,
)
from app.services.ml_assist_service import (
    generate_idle_animation,
    apply_auto_shading,
)
from app.services.pyxres_exporter import (
    generate_pyxel_resource_zip,
    generate_png_spritesheet,
    generate_animated_gif,
    generate_python_runner_script
)

app = FastAPI(
    title="Pyxel Studio API",
    description="Backend procedural generator & asset exporter for Pyxel retro game engine",
    version="1.0.0"
)

# CORS setup for Vite frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health_check():
    ml_meta = get_ml_status()
    return {
        "status": "ok",
        "service": "pyxel-studio-api",
        "version": "2.0.0",
        "local_ml_trained": ml_meta.get("trained", False),
        "local_ml_version": ml_meta.get("model_version", 0),
    }

@app.get("/api/config")
def get_config():
    return {
        "mode": "local-ml",
        "ml_status": get_ml_status(),
    }

# --- Local Self-Learning ML Endpoints ---
@app.get("/api/ml/status")
def api_ml_status():
    """Returns current local self-learning Auto-Polish ML status & metrics"""
    return get_ml_status()

@app.post("/api/ml/sample")
def api_ml_record_sample(req: MlEditPairRequest):
    """Records a real (Before -> After) user edit pair for personalized training"""
    return record_edit_pair(
        before_grid=req.before_grid,
        after_grid=req.after_grid,
        palette=req.palette,
        sprite_name=req.sprite_name,
    )

@app.post("/api/ml/train")
async def api_ml_train():
    """Trains/retrains the local Python Auto-Polish classifier on library + user edit pairs"""
    try:
        return await asyncio.to_thread(train_polish_model)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

@app.post("/api/ml/polish")
async def api_ml_polish(req: MlPolishRequest):
    """Applies the trained local Auto-Polish ML model to clean up a pixel grid"""
    try:
        return await asyncio.to_thread(
            apply_auto_polish,
            req.grid,
            req.palette,
            req.confidence,
            req.enable_erase,
            req.enable_snap,
            req.enable_outline,
        )
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.post("/api/ml/polish/preview")
async def api_ml_polish_preview(req: MlPolishRequest):
    """Returns per-pixel Auto-Polish proposals without committing so users can inspect & reject"""
    try:
        return await asyncio.to_thread(
            preview_auto_polish,
            req.grid,
            req.palette,
            req.confidence,
            req.enable_erase,
            req.enable_snap,
            req.enable_outline,
        )
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.post("/api/ml/feedback")
async def api_ml_feedback(req: MlFeedbackRequest):
    """Records Active Learning rejected proposals (high-weight KEEP) and optionally retrains"""
    try:
        res = await asyncio.to_thread(
            record_active_learning_feedback,
            req.grid,
            [p.model_dump() for p in req.rejected_pixels],
            req.after_grid,
            req.palette,
            req.sprite_name,
            [p.model_dump() for p in req.added_erase_pixels],
            [p.model_dump() for p in req.added_snap_pixels],
        )
        if req.retrain:
            res["ml_status"] = await asyncio.to_thread(train_polish_model)
        else:
            res["ml_status"] = get_ml_status()
        return res
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.post("/api/ml/animate/idle")
async def api_ml_animate_idle(req: MlIdleAnimateRequest):
    """Generates a 4-frame idle (breathe/bounce) animation from a single sprite frame"""
    try:
        return await asyncio.to_thread(generate_idle_animation, req.grid, req.style)
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.post("/api/ml/shade")
async def api_ml_auto_shade(req: MlAutoShadeRequest):
    """Applies directional highlight & shadow shading using active palette colors"""
    try:
        return await asyncio.to_thread(
            apply_auto_shading,
            req.grid,
            req.palette,
            req.light_dir,
            req.strength,
        )
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.get("/api/palette")
def get_palette():
    """Returns the official Pyxel 16-color palette specifications"""
    return PYXEL_PALETTE

@app.post("/api/sprite/generate", response_model=SpriteData)
async def api_generate_sprite(req: SpriteGenerateRequest):
    """Generates procedural 16-color sprite & walk animation with optional prompt steering"""
    req = steer_sprite_request(req)
    sprite_data = await asyncio.to_thread(generate_sprite, req)
    return sprite_data

@app.post("/api/sound/generate", response_model=SoundData)
def api_generate_sound(req: SoundGenerateRequest):
    """Generates sfxr-style procedural Pyxel PSG sound parameters"""
    req = steer_sound_request(req)
    sound_data = generate_sound(req)
    return sound_data

def safe_content_disposition(base_name: str, ext: str) -> dict:
    safe_ascii = re.sub(r'[^a-zA-Z0-9_\-]', '_', base_name).strip('_') or "asset"
    encoded_utf8 = urllib.parse.quote(f"{base_name}.{ext}")
    return {
        "Content-Disposition": f"attachment; filename=\"{safe_ascii}.{ext}\"; filename*=UTF-8''{encoded_utf8}"
    }

@app.post("/api/export/pyxres")
def api_export_pyxres(req: PyxresExportRequest):
    """Exports native Pyxel .pyxres binary resource file for direct pyxel.load(...)"""
    zip_bytes = generate_pyxel_resource_zip(req.sprite, req.sound)
    return Response(
        content=zip_bytes,
        media_type="application/octet-stream",
        headers=safe_content_disposition(req.project_name, "pyxres")
    )

@app.post("/api/export/png")
def api_export_png(req: ExportPngRequest):
    """Exports pixel-perfect upscaled PNG spritesheet or single frame"""
    png_bytes = generate_png_spritesheet(
        sprite=req.sprite,
        scale=req.scale,
        transparent_bg=req.transparent_bg,
        frame_index=req.frame_index,
        bg_color=req.bg_color
    )
    dim = (req.sprite.width or 16) * req.scale
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers=safe_content_disposition(f"{req.sprite.name}_{dim}x{dim}", "png")
    )

@app.post("/api/export/gif")
def api_export_gif(req: ExportPngRequest):
    """Exports looping animated GIF preview with accurate FPS and optional transparency"""
    duration_ms = max(20, int(round(1000 / max(1, req.fps))))
    gif_bytes = generate_animated_gif(
        sprite=req.sprite,
        scale=req.scale,
        transparent_bg=req.transparent_bg,
        frame_duration_ms=duration_ms,
        bg_color=req.bg_color
    )
    return Response(
        content=gif_bytes,
        media_type="image/gif",
        headers=safe_content_disposition(f"{req.sprite.name}_anim", "gif")
    )

@app.post("/api/export/wav")
def api_export_wav(req: ExportWavRequest):
    """Synthesizes and exports pure retro PSG sound as WAV audio file"""
    wav_bytes = synthesize_wav_bytes(req.sound, req.sample_rate)
    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers=safe_content_disposition(req.sound.name, "wav")
    )

@app.post("/api/export/python")
def api_export_python(req: PyxresExportRequest):
    """Generates standalone Python script ready to run with pyxel run app.py"""
    script_str = generate_python_runner_script(req.sprite, req.sound)
    return Response(
        content=script_str,
        media_type="text/plain; charset=utf-8",
        headers=safe_content_disposition(f"{req.project_name}_main", "py")
    )

# --- Storage / Library Endpoints ---
from app.services.storage_service import (
    get_saved_sprites, save_sprite_to_library, delete_sprite_from_library,
    rename_sprite_in_library, update_sprite_metadata_in_library,
    get_saved_sounds, save_sound_to_library, delete_sound_from_library, rename_sound_in_library
)

@app.get("/api/library/sprites")
def api_get_saved_sprites():
    return get_saved_sprites()

@app.post("/api/library/sprites")
def api_save_sprite(payload: dict):
    return save_sprite_to_library(payload)

@app.patch("/api/library/sprites/{item_id}")
def api_update_sprite_metadata(item_id: str, payload: dict):
    name = payload.get("name")
    if name is not None:
        name = str(name).strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
    tags = payload.get("tags") if "tags" in payload else None
    pinned = payload.get("pinned") if "pinned" in payload else None
    if name is None and tags is None and pinned is None:
        raise HTTPException(status_code=400, detail="No metadata fields provided")
    updated = update_sprite_metadata_in_library(item_id, name=name, tags=tags, pinned=pinned)
    if not updated:
        raise HTTPException(status_code=404, detail="Sprite not found")
    return updated

@app.delete("/api/library/sprites/{item_id}")
def api_delete_sprite(item_id: str):
    success = delete_sprite_from_library(item_id)
    return {"status": "ok" if success else "not_found"}

@app.get("/api/library/sounds")
def api_get_saved_sounds():
    return get_saved_sounds()

@app.post("/api/library/sounds")
def api_save_sound(payload: dict):
    return save_sound_to_library(payload)

@app.patch("/api/library/sounds/{item_id}")
def api_rename_sound(item_id: str, payload: dict):
    new_name = payload.get("name", "").strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")
    updated = rename_sound_in_library(item_id, new_name)
    if not updated:
        raise HTTPException(status_code=404, detail="Sound not found")
    return updated

@app.delete("/api/library/sounds/{item_id}")
def api_delete_sound(item_id: str):
    success = delete_sound_from_library(item_id)
    return {"status": "ok" if success else "not_found"}

# Static file serving for compiled production frontend
frontend_dist_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))

if os.path.exists(frontend_dist_dir):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist_dir, "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_frontend_spa(full_path: str):
        file_path = os.path.join(frontend_dist_dir, full_path)
        if full_path and os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_dist_dir, "index.html"))
