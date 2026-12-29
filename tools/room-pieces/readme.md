# Rooms rebuilt from a whole-street picture

Some streets (quest rooms, races) were never released, but players kept whole-street pictures of them, and every piece in those pictures is Tiny Speck's own CC0 art. So a room is **measured, not redrawn**: find which pieces are in the picture, solve where each stands, and draw those pieces there. The pictures are reference only and never go in the repo.

`PY="uv run --with opencv-python-headless --with numpy --with scipy python3"`

1. `$PY scan.py picture.png scan.json` tries the whole library in about a minute. Believe 20 or more `inl`. Dark room: gamma 2.6. Pieces the game does not ship yet: pass a list of their pngs.
2. `$PY tight.py picture.png guesses.json` solves each find to the pixel. Good answers look typed: 421 x 714 at 170 degrees, four times over. An odd skew (`r` and `r2` apart) is a wrong guess.
3. What SIFT misses (small, plain or stretched pieces): match by colour first, then `../model-home/fit.py place` from a rough box. `fit.py colour` gives a layer's brightness, contrast and saturation, a dark room's too.
4. `fit.py show --diff` until the bottom strip is black. Order matters: what overlaps what is read off the picture.
5. Compare the running game with the picture at the picture's own size, a stage at a time.

Say in the room's header what the pictures do not show (walk lines, what sets a change off). First done: `public/js/quest-rooms/being-watched-art.js`.
