"""Export the CREPE "tiny" model from torchcrepe to ONNX for the browser extension.

Run: .venv/bin/python scripts/export_crepe_onnx.py
Needs: pip install -r requirements-dev.txt

Model input:  frames [N, 1024], 16 kHz, each frame mean-centered and scaled to unit std.
Model output: probabilities [N, 360], one per 20-cent pitch bin.
The script checks the ONNX result against PyTorch before it finishes.
"""

from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
import torchcrepe

OUT = Path(__file__).resolve().parents[2] / "extension" / "public" / "models" / "crepe-tiny.onnx"
RATE = 16000
WINDOW = 1024
HOP = 160
CENTS_OFFSET = 1997.3794084376191
FMIN, FMAX = 60.0, 1100.0


def frames_from_audio(audio: np.ndarray) -> np.ndarray:
    """Same framing as torchcrepe: pad 512 on each side, hop 160, normalize each frame."""
    padded = np.pad(audio, WINDOW // 2)
    count = 1 + len(audio) // HOP
    frames = np.stack([padded[i * HOP: i * HOP + WINDOW] for i in range(count)]).astype(np.float32)
    frames -= frames.mean(axis=1, keepdims=True)
    frames /= np.maximum(frames.std(axis=1, keepdims=True), 1e-10)
    return frames


def decode(probs: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Weighted average around the peak (original CREPE method). Mirrors extension/lib/crepe.ts."""
    cents_of_bin = 20 * np.arange(360) + CENTS_OFFSET
    hz_of_bin = 10 * 2 ** (cents_of_bin / 1200)
    allowed = (hz_of_bin >= FMIN) & (hz_of_bin <= FMAX)
    masked = np.where(allowed, probs, 0)
    peak = masked.argmax(axis=1)
    hz = np.empty(len(probs))
    for i, b in enumerate(peak):
        lo, hi = max(0, b - 4), min(360, b + 5)
        w = masked[i, lo:hi]
        hz[i] = 10 * 2 ** ((w @ cents_of_bin[lo:hi]) / w.sum() / 1200)
    return hz, masked[np.arange(len(probs)), peak]


def main() -> None:
    model = torchcrepe.Crepe("tiny")
    weights = Path(torchcrepe.__file__).parent / "assets" / "tiny.pth"
    model.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
    model.eval()

    OUT.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        model,
        torch.zeros(1, WINDOW),
        OUT,
        input_names=["frames"],
        output_names=["probabilities"],
        dynamic_axes={"frames": {0: "n"}, "probabilities": {0: "n"}},
        opset_version=17,
    )
    print(f"wrote {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")

    # Check: ONNX must match PyTorch, and must find the right note on sine waves.
    session = ort.InferenceSession(str(OUT))
    t = np.arange(RATE) / RATE
    for hz_in, midi_in in [(110.0, 45), (220.0, 57), (329.63, 64), (440.0, 69), (698.46, 77)]:
        frames = frames_from_audio(0.5 * np.sin(2 * np.pi * hz_in * t))
        onnx_probs = session.run(None, {"frames": frames})[0]
        with torch.no_grad():
            torch_probs = model(torch.from_numpy(frames)).numpy()
        diff = np.abs(onnx_probs - torch_probs).max()
        hz, periodicity = decode(onnx_probs)
        midi = 69 + 12 * np.log2(np.median(hz[10:-10]) / 440)
        cents_error = (midi - midi_in) * 100
        print(f"{hz_in:7.2f} Hz: max diff {diff:.2e}, error {cents_error:+.1f} cents, periodicity {np.median(periodicity):.2f}")
        assert diff < 1e-4, "ONNX 與 PyTorch 結果不一致"
        # The tiny model is less exact than "full" (up to ~7 cents at some notes).
        # The app's "on pitch" zone is 50 cents, so 10 cents is enough.
        assert abs(cents_error) < 10, "音高誤差超過 10 cents"
    print("OK")


if __name__ == "__main__":
    main()
