#!/usr/bin/env python3
"""
Studio DSP Audio Pack Generator for Elemental Clash.
Synthesizes layered stereo 44.1 kHz BGM loops and fighting-game Foley/Elemental SFX
using NumPy/SciPy physical modeling, FM synthesis, subtractive filtering, and
algorithmic stereo hall reverb, then encodes compact gapless Ogg Vorbis via ffmpeg.

Usage:
  python3 scripts/generate-audio-pack.py
"""

import math
import os
import subprocess
import tempfile
import wave
import numpy as np
from scipy import signal

SR = 44100
OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "apps", "web", "public", "assets", "audio")
)


def stereo(mono: np.ndarray, pan: float = 0.0) -> np.ndarray:
    """Constant-power stereo pan in [-1, 1]. Returns shape (N, 2)."""
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * (math.pi * 0.25)
    return np.column_stack((mono * math.cos(angle), mono * math.sin(angle)))


def soft_clip(buf: np.ndarray, drive: float = 1.4) -> np.ndarray:
    return np.tanh(buf * drive) / math.tanh(drive)


def normalize_stereo(buf: np.ndarray, peak_db: float = -1.5) -> np.ndarray:
    peak = float(np.max(np.abs(buf)))
    if peak < 1e-7:
        return buf
    target = 10.0 ** (peak_db / 20.0)
    return buf * (target / peak)


def biquad_filter(buf: np.ndarray, kind: str, cutoff_hz: float, order: int = 2) -> np.ndarray:
    nyq = SR * 0.5
    norm = np.clip(cutoff_hz / nyq, 0.0005, 0.99)
    b, a = signal.butter(order, norm, btype=kind)
    if buf.ndim == 1:
        return signal.lfilter(b, a, buf)
    return np.column_stack((signal.lfilter(b, a, buf[:, 0]), signal.lfilter(b, a, buf[:, 1])))


def bandpass_filter(buf: np.ndarray, low_hz: float, high_hz: float, order: int = 2) -> np.ndarray:
    nyq = SR * 0.5
    lo = np.clip(low_hz / nyq, 0.0005, 0.95)
    hi = np.clip(high_hz / nyq, lo + 0.005, 0.99)
    b, a = signal.butter(order, [lo, hi], btype="bandpass")
    if buf.ndim == 1:
        return signal.lfilter(b, a, buf)
    return np.column_stack((signal.lfilter(b, a, buf[:, 0]), signal.lfilter(b, a, buf[:, 1])))


def make_reverb_ir(rt60: float = 1.2, damp_hz: float = 4200.0) -> tuple[np.ndarray, np.ndarray]:
    n = int(SR * min(2.2, rt60 * 1.1))
    rng = np.random.default_rng(1337)
    t = np.linspace(0.0, n / SR, n, endpoint=False)
    decay = np.exp(-6.91 * t / max(0.2, rt60))
    ir_l = rng.standard_normal(n) * decay
    ir_r = rng.standard_normal(n) * decay
    # Early stone-hall reflections
    for delay_ms, gain in [(13, 0.65), (27, 0.48), (41, 0.36), (63, 0.25)]:
        idx = int(SR * delay_ms / 1000.0)
        if idx < n:
            ir_l[idx] += gain
            ir_r[min(n - 1, idx + 77)] += gain * 0.92
    # Clear direct spike, damp highs smoothly
    ir_l = biquad_filter(ir_l, "low", damp_hz, order=2)
    ir_r = biquad_filter(ir_r, "low", damp_hz, order=2)
    ir_l /= np.sqrt(np.sum(ir_l**2) + 1e-8)
    ir_r /= np.sqrt(np.sum(ir_r**2) + 1e-8)
    return ir_l, ir_r


IR_SHORT = make_reverb_ir(0.65, 5000.0)
IR_HALL = make_reverb_ir(1.55, 3600.0)


def apply_reverb(buf: np.ndarray, wet: float = 0.24, hall: bool = False) -> np.ndarray:
    ir_l, ir_r = IR_HALL if hall else IR_SHORT
    rev_l = signal.fftconvolve(buf[:, 0], ir_l, mode="full")[: len(buf)]
    rev_r = signal.fftconvolve(buf[:, 1], ir_r, mode="full")[: len(buf)]
    return buf * (1.0 - wet * 0.4) + np.column_stack((rev_l, rev_r)) * wet


def place(dest: np.ndarray, src: np.ndarray, offset_sec: float, gain: float = 1.0) -> None:
    idx = int(round(offset_sec * SR))
    if idx >= len(dest):
        return
    end = min(len(dest), idx + len(src))
    if end <= idx:
        return
    dest[idx:end] += src[: end - idx] * gain


def place_wrap(dest: np.ndarray, src: np.ndarray, offset_sec: float, gain: float = 1.0) -> None:
    """Place sample into a looping track, wrapping tail seamlessly to index 0."""
    n_dest = len(dest)
    idx = int(round(offset_sec * SR)) % n_dest
    n_src = len(src)
    first = min(n_src, n_dest - idx)
    dest[idx : idx + first] += src[:first] * gain
    rem = n_src - first
    if rem > 0:
        dest[: min(rem, n_dest)] += src[first : first + min(rem, n_dest)] * gain


def karplus_strong(freq: float, duration: float, brightness: float = 0.42, seed: int = 7) -> np.ndarray:
    """Physical modeling plucked East-Asian Koto / string voice."""
    n_samples = int(SR * duration)
    period = max(2, int(round(SR / freq)))
    rng = np.random.default_rng(seed)
    buf = rng.uniform(-1.0, 1.0, period)
    out = np.zeros(n_samples, dtype=np.float64)
    damp = 0.996 - 0.002 * (1.0 - brightness)
    prev = 0.0
    for i in range(n_samples):
        idx = i % period
        out[i] = buf[idx]
        nxt = 0.5 * (buf[idx] + prev) * damp
        prev = buf[idx]
        buf[idx] = nxt
    env = np.minimum(1.0, np.arange(n_samples) / (0.004 * SR)) * np.exp(-3.2 * np.arange(n_samples) / n_samples)
    return out * env


def synth_taiko(accent: float = 1.0, pitch: float = 1.0) -> np.ndarray:
    """Deep resonant Sanctuary Taiko drum: chest thump + skin slap + low bloom."""
    dur = 0.58
    n = int(SR * dur)
    t = np.linspace(0.0, dur, n, endpoint=False)
    rng = np.random.default_rng(11)

    # Pitch drop body
    f_start = 148.0 * pitch
    f_end = 44.0 * pitch
    freq_env = f_end + (f_start - f_end) * np.exp(-t * 28.0)
    phase = 2.0 * math.pi * np.cumsum(freq_env) / SR
    body = np.sin(phase) * np.exp(-t * 6.5)
    harm = np.sin(phase * 1.54) * np.exp(-t * 15.0) * 0.35

    # Drumstick skin transient
    slap = biquad_filter(rng.standard_normal(n), "low", 2600.0) * np.exp(-t * 58.0) * 0.55

    mono = soft_clip((body + harm + slap) * accent, drive=1.6)
    return stereo(mono, pan=0.0)


def synth_clack(pan: float = 0.2) -> np.ndarray:
    """Crisp wooden Hyoshigi / martial percussion accent."""
    dur = 0.11
    n = int(SR * dur)
    t = np.linspace(0.0, dur, n, endpoint=False)
    rng = np.random.default_rng(23)
    wood = (
        np.sin(2.0 * math.pi * 1380 * t) * 0.55
        + np.sin(2.0 * math.pi * 2140 * t) * 0.45
    ) * np.exp(-t * 48.0)
    click = bandpass_filter(rng.standard_normal(n), 900.0, 4200.0) * np.exp(-t * 75.0) * 0.5
    return stereo(wood + click, pan=pan)


def synth_shakuhachi_note(freq: float, duration: float, vibrato: float = 5.2, seed: int = 3) -> np.ndarray:
    """Breathy bamboo flute / atmospheric wind-lead voice."""
    n = int(SR * duration)
    t = np.linspace(0.0, duration, n, endpoint=False)
    rng = np.random.default_rng(seed)

    vib = np.sin(2.0 * math.pi * vibrato * t) * np.minimum(1.0, t / 0.25) * 0.008
    # Gentle pitch scoop at attack
    scoop = 1.0 - 0.04 * np.exp(-t * 22.0)
    inst_f = freq * scoop * (1.0 + vib)
    phase = 2.0 * math.pi * np.cumsum(inst_f) / SR

    tone = 0.72 * np.sin(phase) + 0.2 * np.sin(2.0 * phase) + 0.06 * np.sin(3.0 * phase)
    breath = bandpass_filter(rng.standard_normal(n), freq * 0.7, min(6500.0, freq * 5.0)) * 0.16

    att = np.minimum(1.0, t / 0.045)
    rel = np.minimum(1.0, (duration - t) / 0.08)
    env = att * rel
    return (tone + breath) * env


def synth_bass_note(freq: float, duration: float, gritty: bool = False) -> np.ndarray:
    n = int(SR * duration)
    t = np.linspace(0.0, duration, n, endpoint=False)
    phase = 2.0 * math.pi * freq * t
    sub = np.sin(phase) * 0.75
    saw = (2.0 * ((freq * t) % 1.0) - 1.0)
    saw = biquad_filter(saw, "low", 580.0 if gritty else 340.0, order=2) * (0.55 if gritty else 0.35)
    env = np.minimum(1.0, t / 0.008) * np.exp(-t * (2.6 if gritty else 1.8)) * np.minimum(1.0, (duration - t) / 0.02)
    return soft_clip((sub + saw) * env, drive=1.45)


def synth_gong(fundamental: float = 112.0, dur: float = 2.4) -> np.ndarray:
    """Rich metallic bronze Sanctuary Gong with shimmering inharmonic partials."""
    n = int(SR * dur)
    t = np.linspace(0.0, dur, n, endpoint=False)
    rng = np.random.default_rng(42)

    partials = [
        (1.0, 0.75, 1.3),
        (1.52, 0.42, 1.7),
        (2.04, 0.36, 2.2),
        (2.87, 0.25, 2.9),
        (3.71, 0.18, 3.6),
        (5.12, 0.12, 5.2),
    ]
    mono = np.zeros(n, dtype=np.float64)
    for ratio, amp, decay in partials:
        mod = 1.0 + 0.003 * np.sin(2.0 * math.pi * (1.8 + ratio) * t)
        mono += np.sin(2.0 * math.pi * fundamental * ratio * mod * t) * amp * np.exp(-t * decay)

    # Shimmering mallet strike wash
    wash = bandpass_filter(rng.standard_normal(n), 450.0, 4800.0) * np.exp(-t * 4.5) * 0.42
    att = np.minimum(1.0, t / 0.008)
    out = soft_clip((mono + wash) * att, drive=1.35)
    # Slight stereo pitch spread
    l = out
    r = np.roll(out, 190) * 0.96
    return apply_reverb(np.column_stack((l, r)), wet=0.35, hall=True)


# ─────────────────────────────────────────────────────────────────────────────
# BGM TRACKS
# ─────────────────────────────────────────────────────────────────────────────

def build_bgm_menu() -> np.ndarray:
    """Serene 90 BPM Eastern Twilight Sanctuary menu theme (16.0s seamless loop)."""
    bpm = 90.0
    beat = 60.0 / bpm
    bars = 6  # 24 beats = 16.0s
    total_sec = bars * 4 * beat
    track = np.zeros((int(round(total_sec * SR)), 2), dtype=np.float64)
    t = np.linspace(0.0, total_sec, len(track), endpoint=False)

    # Warm breathing D-minor pad (D2, A2, F3, A3, C4)
    pad_notes = [(73.42, 0.45), (110.0, 0.35), (174.61, 0.22), (220.0, 0.18), (261.63, 0.14)]
    pad_l = np.zeros_like(t)
    pad_r = np.zeros_like(t)
    for idx, (freq, amp) in enumerate(pad_notes):
        lfo = 1.0 + 0.0022 * np.sin(2.0 * math.pi * (idx + 1) * t / total_sec)
        pad_l += np.sin(2.0 * math.pi * freq * lfo * t) * amp
        pad_r += np.sin(2.0 * math.pi * freq * (2.0 - lfo) * t + 0.3 * idx) * amp
    sway = 0.72 + 0.28 * np.sin(2.0 * math.pi * 2.0 * t / total_sec)
    track += np.column_stack((pad_l, pad_r)) * sway[:, None] * 0.18

    # Plucked Koto arpeggio cycle across 24 beats
    arp = [
        293.66, 349.23, 440.0, 523.25,
        587.33, 523.25, 440.0, 392.0,
        293.66, 392.0, 440.0, 587.33,
        659.25, 587.33, 440.0, 349.23,
    ]
    for step in range(48):
        freq = arp[step % len(arp)]
        pan = -0.35 + 0.7 * ((step % 4) / 3.0)
        koto = stereo(karplus_strong(freq, 1.5, brightness=0.52, seed=100 + step), pan=pan)
        place_wrap(track, koto, step * (beat * 0.5), gain=0.22)

    # Soft distant Taiko pulse every 2 bars + gentle bamboo flute phrase
    for bar in range(bars):
        if bar % 2 == 0:
            place_wrap(track, synth_taiko(accent=0.65, pitch=0.88), bar * 4 * beat, gain=0.26)
        if bar in (1, 4):
            flute = stereo(synth_shakuhachi_note(587.33 if bar == 1 else 523.25, beat * 2.4, seed=bar), pan=0.25)
            place_wrap(track, flute, (bar * 4 + 1.0) * beat, gain=0.17)

    track = apply_reverb(track, wet=0.34, hall=True)
    return normalize_stereo(soft_clip(track, drive=1.15), peak_db=-2.0)


def build_bgm_battle(intense: bool = False) -> np.ndarray:
    """High-energy martial-arts combat track (134 BPM normal, 150 BPM climax)."""
    bpm = 150.0 if intense else 134.0
    eighth = (60.0 / bpm) * 0.5
    steps = 64  # 8 bars of 4/4 (eighth notes) -> ~14.33s / 12.8s seamless
    total_sec = steps * eighth
    track = np.zeros((int(round(total_sec * SR)), 2), dtype=np.float64)

    # D Phrygian / Minor combat bassline
    bass_bar = [73.42, 73.42, 0, 73.42, 87.31, 0, 98.0, 87.31]
    bass_alt = [65.41, 65.41, 0, 73.42, 82.41, 0, 98.0, 110.0]

    lead_phrase = [
        293.66, 0, 349.23, 392.0, 440.0, 0, 523.25, 440.0,
        392.0, 349.23, 293.66, 0, 392.0, 440.0, 587.33, 523.25,
        293.66, 0, 329.63, 349.23, 440.0, 0, 659.25, 587.33,
        523.25, 440.0, 392.0, 349.23, 329.63, 293.66, 261.63, 293.66,
    ]

    rng = np.random.default_rng(77)

    for s in range(steps):
        bar = s // 8
        b_step = s % 8
        t_pos = s * eighth

        # 1. Taiko martial war drums
        if b_step in (0, 3, 4) or (intense and b_step in (6, 7)):
            acc = 1.0 if b_step == 0 else (0.85 if b_step == 4 else 0.65)
            place_wrap(track, synth_taiko(accent=acc, pitch=1.04 if intense else 0.96), t_pos, gain=0.42)

        # 2. Tight martial percussion & wooden Hyoshigi accents
        if b_step in (2, 6):
            place_wrap(track, synth_clack(pan=-0.35 if b_step == 2 else 0.35), t_pos, gain=0.22)
        if intense or b_step % 2 == 1:
            hat_n = int(SR * 0.045)
            ht = np.linspace(0, 0.045, hat_n, endpoint=False)
            hat = bandpass_filter(rng.standard_normal(hat_n), 5500, 12000) * np.exp(-ht * 75.0)
            place_wrap(track, stereo(hat, pan=0.28 if s % 2 == 0 else -0.28), t_pos, gain=0.14 if intense else 0.09)

        # 3. Gritty bass ostinato
        bass_seq = bass_alt if bar in (3, 7) else bass_bar
        bf = bass_seq[b_step]
        if bf > 0:
            bass = stereo(synth_bass_note(bf, eighth * 0.95, gritty=intense), pan=0.0)
            place_wrap(track, bass, t_pos, gain=0.34)

        # 4. Rapid rhythmic Koto counter-riff on bars 2-7
        koto_f = [293.66, 440.0, 523.25, 440.0, 392.0, 440.0, 587.33, 523.25][b_step]
        if bar >= 1:
            koto = stereo(
                karplus_strong(koto_f * (1.0 if bar % 2 == 0 else 1.0), 0.36, brightness=0.68, seed=200 + s),
                pan=-0.45 if s % 2 == 0 else 0.45,
            )
            place_wrap(track, koto, t_pos, gain=0.19 if intense else 0.14)

        # 5. Shakuhachi / combat lead melody
        lf = lead_phrase[s % len(lead_phrase)]
        if lf > 0:
            flute = stereo(
                synth_shakuhachi_note(lf * (1.0 if not intense else 1.0), eighth * 1.45, seed=300 + s),
                pan=0.15 if bar % 2 == 0 else -0.15,
            )
            place_wrap(track, flute, t_pos, gain=0.22 if intense else 0.18)

    track = apply_reverb(track, wet=0.24, hall=False)
    return normalize_stereo(soft_clip(track, drive=1.35), peak_db=-1.5)


def build_bgm_victory() -> np.ndarray:
    """Heroic 4.5s victory stinger with Gong, Taiko, Koto chord, and triumphant lead."""
    dur = 4.6
    track = np.zeros((int(SR * dur), 2), dtype=np.float64)
    place(track, synth_gong(110.0, 3.8), 0.0, gain=0.45)
    for beat_t, acc in [(0.0, 1.0), (0.28, 0.7), (0.56, 0.95), (1.0, 1.0)]:
        place(track, synth_taiko(accent=acc), beat_t, gain=0.4)
    fanfare = [(293.66, 0.0, 0.3), (392.0, 0.18, 0.3), (440.0, 0.36, 0.35), (587.33, 0.56, 1.8)]
    for freq, start, length in fanfare:
        place(track, stereo(synth_shakuhachi_note(freq, length + 0.4), pan=0.0), start, gain=0.32)
        place(track, stereo(karplus_strong(freq * 2.0, 1.8, brightness=0.72), pan=-0.3), start, gain=0.22)
        place(track, stereo(karplus_strong(freq * 1.5, 1.8, brightness=0.65), pan=0.3), start + 0.03, gain=0.18)
    track = apply_reverb(track, wet=0.32, hall=True)
    fade_out = np.linspace(1.0, 0.0, int(SR * 0.45))
    track[-len(fade_out):] *= fade_out[:, None]
    return normalize_stereo(soft_clip(track, drive=1.25), peak_db=-1.5)


# ─────────────────────────────────────────────────────────────────────────────
# LAYERED FOLEY & ELEMENTAL SFX
# ─────────────────────────────────────────────────────────────────────────────

def build_sfx_ui_confirm() -> np.ndarray:
    n = int(SR * 0.32)
    t = np.linspace(0, 0.32, n, endpoint=False)
    stone = np.sin(2.0 * math.pi * (140 * np.exp(-t * 14) + 55) * t) * np.exp(-t * 18) * 0.7
    chime = (np.sin(2.0 * math.pi * 880 * t) + 0.5 * np.sin(2.0 * math.pi * 1320 * t)) * np.exp(-t * 14) * 0.45
    rng = np.random.default_rng(1)
    click = bandpass_filter(rng.standard_normal(n), 1400, 4800) * np.exp(-t * 55) * 0.5
    out = apply_reverb(stereo(stone + chime + click), wet=0.25)
    return normalize_stereo(soft_clip(out, 1.4), -1.5)


def build_sfx_jump() -> np.ndarray:
    dur = 0.24
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(2)
    air = bandpass_filter(rng.standard_normal(n), 450, 2600) * np.sin(math.pi * t / dur) * 0.55
    cloth = biquad_filter(rng.standard_normal(n), "low", 900) * np.exp(-t * 18) * 0.45
    lift = np.sin(2.0 * math.pi * np.cumsum(160 + 280 * (t / dur)) / SR) * np.exp(-t * 10) * 0.25
    return normalize_stereo(apply_reverb(stereo(air + cloth + lift), wet=0.14), -2.5)


def build_sfx_swing(heavy: bool) -> np.ndarray:
    dur = 0.24 if heavy else 0.14
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(3 if heavy else 4)
    # Two-stage filtered noise whip
    env = (t / dur) ** 0.7 * np.exp(-t * (12.0 if heavy else 24.0))
    noise = rng.standard_normal(n)
    whoosh_lo = bandpass_filter(noise, 220 if heavy else 420, 1100 if heavy else 2600) * env * 0.9
    whoosh_hi = bandpass_filter(noise, 1400, 4500) * np.exp(-t * (20 if heavy else 38)) * 0.4
    tone = np.sin(2.0 * math.pi * np.cumsum((240 if heavy else 420) * np.exp(-t * 7)) / SR) * np.exp(-t * 16) * 0.28
    out = apply_reverb(stereo(whoosh_lo + whoosh_hi + tone), wet=0.15)
    return normalize_stereo(soft_clip(out, 1.3), -2.0)


def build_sfx_hit(tier: str) -> np.ndarray:
    """tier: 'light' | 'heavy' | 'ultimate'"""
    dur = 0.65 if tier == "ultimate" else (0.32 if tier == "heavy" else 0.18)
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(5 if tier == "light" else (6 if tier == "heavy" else 7))

    if tier == "light":
        f0, f1, decay = 185.0, 52.0, 26.0
        crack_lo, crack_hi = 1100.0, 5200.0
    elif tier == "heavy":
        f0, f1, decay = 155.0, 38.0, 14.0
        crack_lo, crack_hi = 750.0, 4200.0
    else:
        f0, f1, decay = 135.0, 28.0, 6.5
        crack_lo, crack_hi = 450.0, 3800.0

    # Layer 1: Sub-bass chest punch
    freq_env = f1 + (f0 - f1) * np.exp(-t * 36.0)
    sub = np.sin(2.0 * math.pi * np.cumsum(freq_env) / SR) * np.exp(-t * decay)

    # Layer 2: Snappy transient snap + crunch
    noise = rng.standard_normal(n)
    crack = bandpass_filter(noise, crack_lo, crack_hi) * np.exp(-t * 48.0) * 0.9
    thud = biquad_filter(noise, "low", 480.0) * np.exp(-t * (decay * 1.4)) * 0.65

    mono = soft_clip(sub * 1.1 + crack + thud, drive=1.9 if tier != "light" else 1.5)
    out = apply_reverb(stereo(mono), wet=0.28 if tier == "ultimate" else 0.16, hall=(tier == "ultimate"))
    return normalize_stereo(out, peak_db=-1.0)


def build_sfx_block() -> np.ndarray:
    dur = 0.22
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(8)
    clang = (
        np.sin(2.0 * math.pi * 1120 * t) * 0.55
        + np.sin(2.0 * math.pi * 1890 * t) * 0.42
        + np.sin(2.0 * math.pi * 2740 * t) * 0.28
    ) * np.exp(-t * 24.0)
    spark = bandpass_filter(rng.standard_normal(n), 2800, 7500) * np.exp(-t * 38.0) * 0.6
    out = apply_reverb(stereo(clang + spark), wet=0.22)
    return normalize_stereo(soft_clip(out, 1.5), -1.5)


def build_sfx_fire() -> np.ndarray:
    dur = 0.55
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(9)
    noise = rng.standard_normal(n)
    roar = biquad_filter(noise, "low", 720.0) * np.exp(-t * 4.8) * 1.1
    whoosh = bandpass_filter(noise, 550, 2400) * np.sin(math.pi * np.minimum(1.0, t / 0.26)) * np.exp(-t * 3.5) * 0.85
    # Crackle bursts
    crackles = (rng.random(n) > 0.996).astype(float) * rng.uniform(0.4, 1.0, n)
    crackles = bandpass_filter(crackles, 1800, 6500) * 1.4
    sub = np.sin(2.0 * math.pi * np.cumsum(140 * np.exp(-t * 5) + 45) / SR) * np.exp(-t * 7.5) * 0.7
    out = apply_reverb(stereo(soft_clip(roar + whoosh + crackles + sub, 1.6)), wet=0.26)
    return normalize_stereo(out, -1.2)


def build_sfx_water() -> np.ndarray:
    dur = 0.52
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(10)
    noise = rng.standard_normal(n)
    whip_env = np.sin(math.pi * np.minimum(1.0, t / 0.18)) * np.exp(-t * 4.5)
    rush = bandpass_filter(noise, 380, 1800) * whip_env * 0.95
    spray = bandpass_filter(noise, 2200, 7200) * np.exp(-t * 5.2) * 0.55
    # Resonant liquid bubble sweep
    liq = np.sin(2.0 * math.pi * np.cumsum(420 - 240 * (t / dur) + 60 * np.sin(2 * math.pi * 18 * t)) / SR) * np.exp(-t * 6.8) * 0.42
    out = apply_reverb(stereo(rush + spray + liq), wet=0.28)
    return normalize_stereo(soft_clip(out, 1.35), -1.5)


def build_sfx_earth() -> np.ndarray:
    dur = 0.65
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(11)
    noise = rng.standard_normal(n)
    rumble = biquad_filter(noise, "low", 210.0) * np.exp(-t * 3.8) * 1.4
    sub = np.sin(2.0 * math.pi * np.cumsum(92 * np.exp(-t * 6) + 32) / SR) * np.exp(-t * 4.5) * 0.95
    # Jagged rock fracture cracks
    cracks = (rng.random(n) > 0.992).astype(float) * np.exp(-t * 4.5)
    cracks = bandpass_filter(cracks, 700, 3200) * 1.2
    out = apply_reverb(stereo(soft_clip(rumble + sub + cracks, 1.7)), wet=0.25)
    return normalize_stereo(out, -1.2)


def build_sfx_air() -> np.ndarray:
    dur = 0.45
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(12)
    noise = rng.standard_normal(n)
    gale = bandpass_filter(noise, 900, 4600) * np.sin(math.pi * np.minimum(1.0, t / 0.2)) * np.exp(-t * 4.8) * 0.95
    # Singing gale whistle sweeping upward then down
    f_sweep = 480 + 520 * np.sin(math.pi * np.minimum(1.0, t / 0.3))
    whistle = np.sin(2.0 * math.pi * np.cumsum(f_sweep) / SR) * np.exp(-t * 5.8) * 0.35
    out = apply_reverb(stereo(gale + whistle), wet=0.28)
    return normalize_stereo(soft_clip(out, 1.25), -1.5)


def build_sfx_ult_activate() -> np.ndarray:
    dur = 0.72
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(13)
    sweep_f = 180.0 * (2.0 ** (t * 2.4))
    surge = (np.sin(2.0 * math.pi * np.cumsum(sweep_f) / SR) + 0.4 * np.sin(2.0 * math.pi * np.cumsum(sweep_f * 1.5) / SR)) * np.sin(math.pi * np.minimum(1.0, t / 0.55)) * np.exp(-t * 2.2)
    boom = np.sin(2.0 * math.pi * np.cumsum(110 * np.exp(-t * 8) + 36) / SR) * np.exp(-t * 4.2) * 0.8
    shimmer = bandpass_filter(rng.standard_normal(n), 1800, 7500) * np.exp(-t * 4.0) * 0.45
    out = apply_reverb(stereo(soft_clip(surge * 0.65 + boom + shimmer, 1.4)), wet=0.36, hall=True)
    return normalize_stereo(out, -1.2)


def build_sfx_countdown() -> np.ndarray:
    dur = 0.25
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    bell = (np.sin(2.0 * math.pi * 587.33 * t) * 0.65 + np.sin(2.0 * math.pi * 1174.66 * t) * 0.3) * np.exp(-t * 14.0)
    wood = synth_clack(0.0)[:, 0] * 0.45
    bell[: len(wood)] += wood[: len(bell)]
    return normalize_stereo(apply_reverb(stereo(bell), wet=0.25), -2.0)


def build_sfx_round_fight() -> np.ndarray:
    dur = 0.95
    track = np.zeros((int(SR * dur), 2), dtype=np.float64)
    place(track, synth_gong(146.83, 0.92), 0.0, gain=0.65)
    place(track, synth_taiko(accent=1.0), 0.0, gain=0.75)
    # Sharp blade-draw ring
    t = np.linspace(0, 0.5, int(SR * 0.5), endpoint=False)
    blade = (np.sin(2.0 * math.pi * 2349.3 * t) * 0.4 + np.sin(2.0 * math.pi * 3520.0 * t) * 0.25) * np.exp(-t * 8.5)
    place(track, stereo(blade), 0.02, gain=0.38)
    return normalize_stereo(soft_clip(track, 1.35), -1.2)


def build_sfx_ko_gong() -> np.ndarray:
    dur = 2.6
    track = synth_gong(98.0, dur)
    place(track, synth_taiko(accent=1.1, pitch=0.78), 0.0, gain=0.85)
    place(track, build_sfx_hit("ultimate")[: int(SR * 0.65)], 0.0, gain=0.7)
    return normalize_stereo(soft_clip(track, 1.45), -1.0)


def save_ogg(samples: np.ndarray, filename: str, bitrate: str = "112k") -> int:
    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, filename)
    pcm = np.clip(samples, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype(np.int16)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = tmp.name

    try:
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm16.tobytes())

        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                wav_path,
                "-c:a",
                "libvorbis",
                "-b:a",
                bitrate,
                out_path,
            ],
            check=True,
        )
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)

    return os.path.getsize(out_path)


def main() -> None:
    specs = [
        ("bgm-menu.ogg", build_bgm_menu(), "112k"),
        ("bgm-battle.ogg", build_bgm_battle(intense=False), "112k"),
        ("bgm-battle-intense.ogg", build_bgm_battle(intense=True), "112k"),
        ("bgm-victory.ogg", build_bgm_victory(), "112k"),
        ("sfx-ui-confirm.ogg", build_sfx_ui_confirm(), "96k"),
        ("sfx-jump.ogg", build_sfx_jump(), "96k"),
        ("sfx-swing-light.ogg", build_sfx_swing(heavy=False), "96k"),
        ("sfx-swing-heavy.ogg", build_sfx_swing(heavy=True), "96k"),
        ("sfx-hit-light.ogg", build_sfx_hit("light"), "96k"),
        ("sfx-hit-heavy.ogg", build_sfx_hit("heavy"), "96k"),
        ("sfx-hit-ultimate.ogg", build_sfx_hit("ultimate"), "96k"),
        ("sfx-block.ogg", build_sfx_block(), "96k"),
        ("sfx-cast-fire.ogg", build_sfx_fire(), "96k"),
        ("sfx-cast-water.ogg", build_sfx_water(), "96k"),
        ("sfx-cast-earth.ogg", build_sfx_earth(), "96k"),
        ("sfx-cast-air.ogg", build_sfx_air(), "96k"),
        ("sfx-ult-activate.ogg", build_sfx_ult_activate(), "96k"),
        ("sfx-countdown.ogg", build_sfx_countdown(), "96k"),
        ("sfx-round-fight.ogg", build_sfx_round_fight(), "96k"),
        ("sfx-ko-gong.ogg", build_sfx_ko_gong(), "96k"),
    ]

    total = 0
    for name, audio, bitrate in specs:
        sz = save_ogg(audio, name, bitrate=bitrate)
        total += sz
        print(f"Generated {name:26s} -> {sz / 1024:6.1f} KB")

    print(f"Total audio pack size: {total / 1024:.1f} KB ({len(specs)} files)")


if __name__ == "__main__":
    main()
