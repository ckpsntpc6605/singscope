"""Get the audio of a YouTube video with yt-dlp. For local, personal use only."""

import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import yt_dlp

MAX_SECONDS = 10 * 60
_VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}
# pip installs Deno next to the Python interpreter (yt-dlp[deno]). It may not be on PATH.
_DENO = Path(sys.executable).parent / "deno"


class YoutubeError(Exception):
    """A problem the user can fix (bad URL, video too long). The message is shown as is."""


def parse_video_id(url: str) -> str:
    parsed = urlparse(url.strip() if "://" in url else f"https://{url.strip()}")
    host = (parsed.hostname or "").lower()
    if host == "youtu.be":
        candidate = parsed.path.lstrip("/").split("/")[0]
    elif host in _HOSTS and parsed.path == "/watch":
        candidate = parse_qs(parsed.query).get("v", [""])[0]
    elif host in _HOSTS and parsed.path.startswith(("/shorts/", "/live/", "/embed/")):
        candidate = parsed.path.split("/")[2]
    else:
        raise YoutubeError("這不是 YouTube 影片網址。")
    if not _VIDEO_ID.match(candidate):
        raise YoutubeError("網址裡找不到有效的影片 ID。")
    return candidate


def _options(**extra) -> dict:
    options = {"quiet": True, "no_warnings": True, "noplaylist": True, **extra}
    if _DENO.exists():
        options["js_runtimes"] = {"deno": {"path": str(_DENO)}}
    return options


def video_title(video_id: str) -> tuple[str, float]:
    """Return (title, duration in seconds). Raises YoutubeError if the video is too long."""
    with yt_dlp.YoutubeDL(_options()) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=False)
    duration = float(info.get("duration") or 0)
    if duration > MAX_SECONDS:
        raise YoutubeError(f"影片長 {duration / 60:.1f} 分鐘，超過 {MAX_SECONDS // 60} 分鐘的上限。")
    return info.get("title") or video_id, duration


def fetch_audio(video_id: str, folder: Path) -> Path:
    """Download the best audio stream to folder/original.<ext> and return its path."""
    options = _options(format="bestaudio/best", outtmpl=str(folder / "original.%(ext)s"))
    with yt_dlp.YoutubeDL(options) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=True)
    return Path(ydl.prepare_filename(info))
