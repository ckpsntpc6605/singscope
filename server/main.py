"""SingScope local API. Run: uvicorn main:app --reload --port 8000"""

import os
import shutil
import threading
import time
import uuid
from pathlib import Path
from typing import Literal

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

import storage
from worker import pipeline, transpose, youtube

ALLOWED_SUFFIXES = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"}
MAX_SEMITONES = 12
MAX_NAME_LENGTH = 200


def youtube_enabled() -> bool:
    # Off by default: downloading from YouTube is for local, personal use only.
    return os.environ.get("SINGSCOPE_ENABLE_YOUTUBE") == "1"

app = FastAPI(title="SingScope")

# One song at a time: Demucs uses a lot of memory.
_process_lock = threading.Lock()
# One lock per transposed file, so two requests do not render the same file twice.
_transpose_locks: dict[Path, threading.Lock] = {}
_transpose_locks_guard = threading.Lock()


@app.on_event("startup")
def mark_interrupted_jobs() -> None:
    for meta in storage.list_metas():
        if meta["status"] not in ("ready", "error"):
            storage.update_meta(meta["id"], status="error", error="伺服器在處理途中重新啟動，請重新上傳。")


def _error_text(exc: Exception) -> str:
    if isinstance(exc, youtube.YoutubeError):
        return str(exc)
    detail = getattr(exc, "stderr", b"") or b""
    if isinstance(detail, bytes):
        detail = detail.decode(errors="replace")
    return f"{exc}\n{detail[-500:]}".strip()


def _run_pipeline(song_id: str, original: Path) -> None:
    with _process_lock:
        try:
            pipeline.process(
                storage.song_dir(song_id),
                original,
                on_status=lambda status: storage.update_meta(song_id, status=status),
            )
            storage.update_meta(song_id, status="ready")
        except Exception as exc:  # noqa: BLE001 - report every failure to the user
            storage.update_meta(song_id, status="error", error=_error_text(exc))


def _run_youtube(song_id: str, video_id: str) -> None:
    with _process_lock:
        folder = storage.song_dir(song_id)
        try:
            storage.update_meta(song_id, status="downloading")
            original = youtube.fetch_audio(video_id, folder)
            pipeline.process(folder, original, on_status=lambda status: storage.update_meta(song_id, status=status))
            storage.update_meta(song_id, status="ready")
        except Exception as exc:  # noqa: BLE001 - report every failure to the user
            storage.update_meta(song_id, status="error", error=_error_text(exc))


def _run_reanalyze(song_id: str) -> None:
    with _process_lock:
        try:
            storage.update_meta(song_id, status="analyzing")
            pipeline.analyze(storage.song_dir(song_id))
            storage.update_meta(song_id, status="ready")
        except Exception as exc:  # noqa: BLE001 - report every failure to the user
            storage.update_meta(song_id, status="error", error=_error_text(exc))


def _get_meta(song_id: str) -> dict:
    try:
        return storage.read_meta(song_id)
    except storage.SongNotFound:
        raise HTTPException(404, "找不到這首歌")


@app.get("/health")
def health() -> dict:
    return {"youtube": youtube_enabled()}


class YoutubeImport(BaseModel):
    url: str


@app.post("/songs/youtube", status_code=201)
def import_youtube(body: YoutubeImport, background: BackgroundTasks) -> dict:
    if not youtube_enabled():
        raise HTTPException(404, "YouTube 匯入沒有開啟。啟動伺服器時加上 SINGSCOPE_ENABLE_YOUTUBE=1。")
    try:
        video_id = youtube.parse_video_id(body.url)
    except youtube.YoutubeError as exc:
        raise HTTPException(400, str(exc))

    # Same video imported before (and not failed): reuse it.
    for meta in storage.list_metas():
        source = meta.get("source") or {}
        if source.get("videoId") == video_id and meta["status"] != "error":
            return meta

    try:
        title, _ = youtube.video_title(video_id)
    except youtube.YoutubeError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:  # noqa: BLE001 - yt-dlp raises many error types
        raise HTTPException(502, f"無法讀取這部影片：{exc}")

    song_id = uuid.uuid4().hex
    storage.create_song_dir(song_id)
    now = time.time()
    meta = {"id": song_id, "filename": title, "status": "queued", "error": None,
            "source": {"type": "youtube", "videoId": video_id}, "createdAt": now, "updatedAt": now}
    storage.write_meta(song_id, meta)
    background.add_task(_run_youtube, song_id, video_id)
    return meta


@app.post("/songs", status_code=201)
def upload_song(file: UploadFile, background: BackgroundTasks) -> dict:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        raise HTTPException(400, f"不支援的格式：{suffix or '無副檔名'}。可用：{', '.join(sorted(ALLOWED_SUFFIXES))}")

    song_id = uuid.uuid4().hex
    folder = storage.create_song_dir(song_id)
    original = folder / f"original{suffix}"
    with original.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    now = time.time()
    meta = {"id": song_id, "filename": file.filename, "status": "queued", "error": None,
            "createdAt": now, "updatedAt": now}
    storage.write_meta(song_id, meta)
    background.add_task(_run_pipeline, song_id, original)
    return meta


@app.get("/songs")
def list_songs() -> list[dict]:
    return storage.list_metas()


@app.get("/songs/{song_id}")
def get_song(song_id: str) -> dict:
    return _get_meta(song_id)


class SongUpdate(BaseModel):
    filename: str


@app.patch("/songs/{song_id}")
def rename_song(song_id: str, body: SongUpdate) -> dict:
    _get_meta(song_id)
    name = body.filename.strip()
    if not name:
        raise HTTPException(400, "歌名不能是空的")
    if len(name) > MAX_NAME_LENGTH:
        raise HTTPException(400, f"歌名最多 {MAX_NAME_LENGTH} 個字")
    return storage.update_meta(song_id, filename=name)


@app.post("/songs/{song_id}/reanalyze", status_code=202)
def reanalyze_song(song_id: str, background: BackgroundTasks) -> dict:
    meta = _get_meta(song_id)
    if meta["status"] not in ("ready", "error"):
        raise HTTPException(409, "這首歌還在處理中")
    if not (storage.song_dir(song_id) / "vocals.wav").exists():
        raise HTTPException(409, "這首歌還沒分離出人聲，沒辦法重新分析。請重新匯入。")
    meta = storage.update_meta(song_id, status="queued", error=None)
    background.add_task(_run_reanalyze, song_id)
    return meta


@app.get("/songs/{song_id}/pitch")
def get_pitch(song_id: str) -> FileResponse:
    if _get_meta(song_id)["status"] != "ready":
        raise HTTPException(409, "這首歌還在處理中")
    return FileResponse(storage.song_dir(song_id) / "pitch.json", media_type="application/json")


@app.get("/songs/{song_id}/audio")
def get_audio(
    song_id: str,
    track: Literal["mix", "instrumental", "vocals"] = "mix",
    semitones: int = Query(0, ge=-MAX_SEMITONES, le=MAX_SEMITONES),
) -> FileResponse:
    if _get_meta(song_id)["status"] != "ready":
        raise HTTPException(409, "這首歌還在處理中")

    folder = storage.song_dir(song_id)
    source = folder / f"{track}.wav"
    if semitones == 0:
        return FileResponse(source, media_type="audio/wav")

    shifted = folder / f"{track}_shift_{semitones:+d}.wav"
    with _transpose_locks_guard:
        lock = _transpose_locks.setdefault(shifted, threading.Lock())
    with lock:
        if not shifted.exists():
            transpose.transpose(source, shifted, semitones)
    return FileResponse(shifted, media_type="audio/wav")
