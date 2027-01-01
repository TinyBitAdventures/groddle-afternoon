#!/usr/bin/env python3
"""Cuts the sounds that survive only inside the composer's own clips (Austin 2027-01-01).

Daniel Simmons' "Glitch Sound Thingy-Doer" (his Glitch sound effects album) pairs Tiny Speck's animations with the
sounds he made for them. The frog's propeller is in yoga_frog-1.mp4 and nowhere else: flying alone at 0 to 1.9 s,
hovering alone at 7.5 to 8.8 s. npc_yoga_frog.js:417 and :450 loop each 999 times, so each is cut to one period.
Mailbox.mp4 has three sounds with silence between: the last two are INTERACT_MAILBOX and MAILBOX_ALL_DONE (0.96 and 0.99
against our recordings), and the first, under the has_mail wobble, is HAS_MAIL (npc_mailbox.js:337, looped 999 times).

Each file is its period several times over. The game loops from the second copy to the last but one
(mail-courier-feature.js FROG_LOOPS, mailbox-art.js HOME_MAIL_SOUND), so the silence an MP3 carries at its ends is never heard. Level as in the clip.

Run from the game repo: python3 tools/sound/composer-clips.py (needs numpy, ffmpeg and ../research).
"""
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ALBUM = ROOT.parent / 'research/goodnight-groddle-archive/glitch-audio/Daniel Simmons Indiegogo Albums'
SR = 44100
JOIN = int(0.06 * SR)
# key: (clip, start, period, copies), in samples. The frog's periods are where the waveform best meets itself (research/hunts/2027-01-01-sounds/frog.py);
# the Mailbox's is the whole sound, less the join.
CUTS = {
    'MOVE_FROG': ('yoga_frog-1.mp4', 14994, 34947, 6),
    'IDLE_FROG': ('yoga_frog-1.mp4', 337806, 37853, 6),
    'HAS_MAIL': ('Mailbox.mp4', 11715, 95069, 4),
}


def main():
    up = np.sin(np.linspace(0, np.pi / 2, JOIN))[:, None]
    down = np.cos(np.linspace(0, np.pi / 2, JOIN))[:, None]
    for key, (name, start, period, copies) in CUTS.items():
        clip = next(ALBUM.rglob(name))
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(clip), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).reshape(-1, 2)
        one = x[start:start + period].copy()
        one[:JOIN] = one[:JOIN] * up + x[start + period:start + period + JOIN] * down
        out = ROOT / f'public/assets/audio/sfx/{key}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-b:a', '160k', str(out)],
                       input=np.concatenate([one] * copies).astype(np.float32).tobytes(), check=True)
        print(json.dumps({'key': key, 'periodSeconds': round(period / SR, 5), 'bytes': out.stat().st_size}))


if __name__ == '__main__':
    main()
