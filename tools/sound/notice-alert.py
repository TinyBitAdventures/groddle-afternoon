"""The notification area's alert (NOTICE_ALERT, ours, CC0): the chat sound (INCOMING_CHAT.mp3, one tap
round 1.2 kHz) as one soft note with no click, 11 dB under it.

    python3 tools/sound/notice-alert.py      # from spike/; writes public/assets/audio/sfx/NOTICE_ALERT.mp3
"""
import subprocess
import numpy as np

R = 48000
DUR, FROM, TO, PEAK_DB = 0.16, 1110, 1240, -11
t = np.arange(int(DUR * R)) / R
pitch = FROM + (TO - FROM) * (1 - np.exp(-t / 0.018))
phase = 2 * np.pi * np.cumsum(pitch) / R
loud = np.minimum(1, t / 0.006) * np.exp(-t / (DUR / 5)) * np.minimum(1, (DUR - t) / 0.02)
x = (np.sin(phase) + 0.06 * np.sin(2 * phase)) * loud
x = np.r_[x / np.abs(x).max() * 10 ** (PEAK_DB / 20), np.zeros(1200)]
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-b:a', '128k',
                'public/assets/audio/sfx/NOTICE_ALERT.mp3'], input=x.astype(np.float32).tobytes(), check=True)
