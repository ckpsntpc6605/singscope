import subprocess
from pathlib import Path

SAMPLE_RATE = 44100


def to_wav(src: Path, dst: Path) -> None:
    """Decode any format ffmpeg reads (mp3, m4a, flac...) into 44.1 kHz stereo WAV."""
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
         "-ac", "2", "-ar", str(SAMPLE_RATE), "-sample_fmt", "s16", str(dst)],
        check=True,
        capture_output=True,
    )
