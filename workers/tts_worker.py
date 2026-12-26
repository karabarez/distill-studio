#!/usr/bin/env python3
"""
DistillStudio — Optional Local TTS Worker (MIT)
100% offline neural TTS:
  kokoro       Kokoro-82M preset voices (pip install kokoro soundfile numpy)
  clone-local  Chatterbox voice cloning (pip install chatterbox-tts soundfile numpy)
Edge-TTS does not use this worker; it runs in Node (src/lib/edgeTts.ts).

Outputs JSON to stdout: { audioDataUrl, durationMs, words: [{ word, startMs, endMs }] }
"""

import argparse
import base64
import contextlib
import io
import json
import os
import re
import sys


# Chatterbox stops after about 40 seconds of speech per call, so longer text goes in pieces.
MAX_CLONE_CHARS = 280


def encode_result(samples, sample_rate: int, text: str):
    """Builds the response, spreading words proportionally across the actual audio length."""
    import soundfile as sf

    buf = io.BytesIO()
    sf.write(buf, samples, sample_rate, format="WAV", subtype="PCM_16")
    duration_ms = round((len(samples) / sample_rate) * 1000)

    tokens = [t for t in text.split() if t.strip()]
    total_chars = sum(max(2, len(re.sub(r"[^a-zA-Z0-9]", "", t))) for t in tokens) or 1
    words = []
    cursor = 80
    usable = max(500, duration_ms - 180)
    for t in tokens:
        w_len = max(2, len(re.sub(r"[^a-zA-Z0-9]", "", t)))
        dur = round((w_len / total_chars) * usable)
        words.append({"word": t, "startMs": cursor, "endMs": cursor + dur})
        cursor += dur

    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return {
        "audioDataUrl": f"data:audio/wav;base64,{b64}",
        "durationMs": duration_ms,
        "words": words,
    }


def split_text(text: str, max_chars: int = MAX_CLONE_CHARS):
    """Groups whole sentences into pieces, splitting a sentence only if it is too long itself."""
    pieces = [""]
    for sentence in re.split(r"(?<=[.!?])\s+", text.strip()):
        units = [sentence] if len(sentence) <= max_chars else sentence.split()
        for unit in units:
            if pieces[-1] and len(pieces[-1]) + 1 + len(unit) > max_chars:
                pieces.append("")
            pieces[-1] = f"{pieces[-1]} {unit}".strip()
    return [p for p in pieces if p]


def synth_kokoro(text: str, voice: str):
    """100% offline local neural TTS via Kokoro-82M."""
    try:
        import numpy as np
        import soundfile  # noqa: F401  (used by encode_result)
        from kokoro import KPipeline
    except ImportError as exc:
        raise RuntimeError(
            "Offline Kokoro-82M not installed. Run: pip install kokoro soundfile numpy"
        ) from exc

    pipeline = KPipeline(lang_code="a")
    k_voice = voice if voice.startswith(("af_", "am_", "bf_", "bm_")) else "am_michael"
    chunks = []
    for _, _, audio_arr in pipeline(text, voice=k_voice, speed=1.0):
        chunks.append(audio_arr)
    full = np.concatenate(chunks) if chunks else np.zeros(24000, dtype=np.float32)

    return encode_result(full, 24000, text)


def synth_clone(text: str, sample_path: str):
    """100% offline voice cloning via Chatterbox TTS (MIT)."""
    # Runs operations that Apple Silicon GPUs lack on the CPU instead of failing.
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    try:
        import numpy as np
        import soundfile  # noqa: F401  (used by encode_result)
        import torch
        from chatterbox.tts import ChatterboxTTS
    except ImportError as exc:
        raise RuntimeError(
            "Offline voice cloning requires Chatterbox TTS. "
            "Run: pip install chatterbox-tts soundfile numpy"
        ) from exc

    if torch.backends.mps.is_available():
        device = "mps"
    elif torch.cuda.is_available():
        device = "cuda"
    else:
        device = "cpu"

    model = ChatterboxTTS.from_pretrained(device=device)
    model.prepare_conditionals(sample_path)
    pause = np.zeros(int(model.sr * 0.15), dtype=np.float32)
    parts = []
    for piece in split_text(text):
        if parts:
            parts.append(pause)
        parts.append(model.generate(piece).squeeze(0).cpu().numpy())
    return encode_result(np.concatenate(parts), model.sr, text)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["kokoro", "clone-local"], default="kokoro")
    parser.add_argument("--voice", default="am_michael")
    parser.add_argument("--sample", help="WAV of the voice to clone (clone-local only)")
    parser.add_argument("--text", required=True)
    args = parser.parse_args()
    if args.provider == "clone-local" and not args.sample:
        parser.error("--sample is required for clone-local")

    # Model libraries print progress, which would corrupt the JSON on stdout.
    with contextlib.redirect_stdout(sys.stderr):
        if args.provider == "clone-local":
            res = synth_clone(args.text, args.sample)
        else:
            res = synth_kokoro(args.text, args.voice)
    sys.stdout.write(json.dumps(res))


if __name__ == "__main__":
    main()
