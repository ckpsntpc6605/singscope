"""Find the pitch curve of a vocal track with CREPE."""

import os
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchcrepe
from scipy.signal import medfilt, resample_poly

CREPE_RATE = 16000
HOP_SECONDS = 0.01
HOP = int(CREPE_RATE * HOP_SECONDS)
MIN_PERIODICITY = 0.5
MIN_DB = -45.0


def _device() -> str:
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def _model(device: str) -> str:
    # "full" is the most accurate but about 10x slower than "tiny" on CPU.
    return os.environ.get("SINGSCOPE_CREPE_MODEL", "tiny" if device == "cpu" else "full")


_CENTS_OF_BIN = 20 * torch.arange(360, dtype=torch.float32) + 1997.3794084376191


def _weighted_argmax(probabilities: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
    """Weighted average of the 9 bins around the peak (original CREPE method).

    torchcrepe's own weighted_argmax adds random noise ("dither") to its weights,
    which shifts every result by a random few cents per process. This version is exact.
    Input shape: (batch, 360, frames). Bins outside fmin/fmax are already -inf.
    """
    peak = probabilities.argmax(dim=1, keepdim=True)
    bins = torch.arange(360, device=probabilities.device).view(1, 360, 1)
    in_window = (bins >= peak - 4) & (bins <= peak + 4) & torch.isfinite(probabilities)
    weights = torch.where(in_window, probabilities, torch.zeros_like(probabilities))
    cents_of_bin = _CENTS_OF_BIN.to(probabilities.device).view(1, 360, 1)
    cents = (weights * cents_of_bin).sum(dim=1) / weights.sum(dim=1).clamp_min(1e-9)
    return peak.squeeze(1), 10 * 2 ** (cents / 1200)


def hz_to_midi(hz: np.ndarray) -> np.ndarray:
    return 69 + 12 * np.log2(hz / 440.0)


def _frame_db(audio: np.ndarray) -> np.ndarray:
    n_frames = len(audio) // HOP + 1
    padded = np.pad(audio, (0, n_frames * HOP - len(audio) + HOP))
    frames = padded[: n_frames * HOP].reshape(n_frames, HOP)
    rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12)
    return 20 * np.log10(rms)


def analyze(audio: np.ndarray, sample_rate: int) -> dict:
    """Return {"hop": seconds, "midi": [float | None, ...]} for mono float audio."""
    if sample_rate != CREPE_RATE:
        audio = resample_poly(audio, CREPE_RATE, sample_rate).astype(np.float32)

    device = _device()
    pitch, periodicity = torchcrepe.predict(
        torch.from_numpy(audio)[None],
        CREPE_RATE,
        hop_length=HOP,
        fmin=60.0,
        fmax=1100.0,
        model=_model(device),
        batch_size=512,
        device=device,
        # Sub-bin precision without noise. The default (viterbi) snaps to 20-cent bins.
        decoder=_weighted_argmax,
        return_periodicity=True,
    )
    pitch = pitch[0].cpu().numpy()
    periodicity = medfilt(periodicity[0].cpu().numpy(), 5)

    loudness = _frame_db(audio)[: len(pitch)]
    loudness = np.pad(loudness, (0, len(pitch) - len(loudness)), constant_values=-120)

    midi = medfilt(hz_to_midi(pitch), 5)
    voiced = (periodicity >= MIN_PERIODICITY) & (loudness >= MIN_DB)

    return {
        "hop": HOP_SECONDS,
        "midi": [round(float(m), 2) if v else None for m, v in zip(midi, voiced)],
    }


def analyze_file(path: Path) -> dict:
    audio, sample_rate = sf.read(path, dtype="float32", always_2d=True)
    return analyze(audio.mean(axis=1), sample_rate)
