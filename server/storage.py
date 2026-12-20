"""File storage for songs.

All disk access goes through this module. To move to cloud storage
(Cloudflare R2 or S3) later, change only this file.
"""

import json
import os
import re
import threading
import time
from pathlib import Path

DATA_DIR = Path(os.environ.get("SINGSCOPE_DATA", Path(__file__).parent / "data"))
SONGS_DIR = DATA_DIR / "songs"

_ID_PATTERN = re.compile(r"^[0-9a-f]{32}$")
# A rename and a status change from the worker can land at the same time. Without this lock, one could undo the other.
_meta_lock = threading.Lock()


class SongNotFound(Exception):
    pass


def song_dir(song_id: str) -> Path:
    # The id pattern blocks path traversal such as "../../etc".
    if not _ID_PATTERN.match(song_id):
        raise SongNotFound(song_id)
    return SONGS_DIR / song_id


def create_song_dir(song_id: str) -> Path:
    path = song_dir(song_id)
    path.mkdir(parents=True, exist_ok=False)
    return path


def read_meta(song_id: str) -> dict:
    meta_path = song_dir(song_id) / "meta.json"
    if not meta_path.exists():
        raise SongNotFound(song_id)
    return json.loads(meta_path.read_text())


def write_meta(song_id: str, meta: dict) -> None:
    meta_path = song_dir(song_id) / "meta.json"
    tmp_path = meta_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(meta, ensure_ascii=False))
    tmp_path.replace(meta_path)


def update_meta(song_id: str, **changes) -> dict:
    with _meta_lock:
        meta = {**read_meta(song_id), **changes, "updatedAt": time.time()}
        write_meta(song_id, meta)
        return meta


def list_metas() -> list[dict]:
    if not SONGS_DIR.exists():
        return []
    metas = []
    for path in SONGS_DIR.iterdir():
        meta_path = path / "meta.json"
        if meta_path.exists():
            metas.append(json.loads(meta_path.read_text()))
    return sorted(metas, key=lambda m: m["createdAt"], reverse=True)
