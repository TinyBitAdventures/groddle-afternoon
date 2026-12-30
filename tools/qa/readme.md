# QA helpers

Shared tools for checking the game by hand, in lanes and before a release. No dependencies
beyond the repo's own Playwright.

## serve.mjs: a static server that keeps up

    node tools/qa/serve.mjs public 8940

`python3 -m http.server` drops connections under the game's burst of module and asset loads,
and the game stalls at the loading card. This one has a deep listen backlog and keep-alive,
sends nothing cached, redirects `/play` to `/play/`, never serves outside the folder, binds
127.0.0.1 only and refuses 8793 (the realtime server). Ctrl-C closes it cleanly.
`tools/serve-static.mjs` is the same server under its old name.

## browser-lock.mjs: one browser at a time

Groddle tabs take 1.5 to 2 GB each, so every lane shares one headless Chrome. The lock is a
folder made with `mkdir`, the same lock the lanes' shell scripts take by hand.

    export GRODDLE_BROWSER_LOCK=<scratch>/locks/browser   # share it with the lanes (default ~/.cache/groddle/locks/browser)
    node tools/qa/browser-lock.mjs run -- node my-shots.mjs   # wait, take it, run, release
    node tools/qa/browser-lock.mjs status                     # who holds it
    node tools/qa/browser-lock.mjs wait --wait=600            # wait until it is free

- Release only removes a lock that carries our own token: never someone else's.
- A waiter breaks a lock only when its owner pid on this machine has exited, or when a shell
  script's bare lock (no owner file) is older than `--stale` (default 3600 s). A lock whose
  owner is still running is never broken.
- The lock is released on exit, on Ctrl-C, SIGTERM and SIGHUP.

In a script, `openBrowser()` from `browser.mjs` takes the lock and launches Chrome with the
project's flags (`--use-angle=metal --enable-gpu`, plus
`--disable-features=LocalNetworkAccessChecks` with `online: true`); `close()` closes Chrome and
releases the lock.

**The release gate owns the browser** (2026-12-05). While `tools/release/gate.mjs` runs its browser
tests it keeps a marker file beside the lock (`release-gate`, or `$GRODDLE_RELEASE_MARKER`) with its
pid and a token. Every other caller of `acquireLock` / `openBrowser` / `browser-lock.mjs run` waits
until it is gone ("the release gate (pid N) owns the browser"); the gate's own tests carry the token in
`$GRODDLE_RELEASE_GATE`. A marker whose pid has exited is ignored. `status` shows it. A shell
script's bare `mkdir` lock does not look at it.

## browser-turn.mjs: lock waits outside test timeouts

    node --test --import ./tools/qa/browser-turn.mjs tests/*.test.js     # npm test does this

node:test cannot stretch a running test's timeout, and a browser test used to wait for the lock
inside its own test or hook, so the queue counted against its timeout (a 300 s test timed out
after 300 s of waiting on 2026-12-05). Preloaded, this takes the lock in each browser test file's
process before the file loads, when the file opens a browser (`browser-tests.mjs`: `openBrowser(`,
`chromium/firefox/webkit.launch(`, `createRenderer(`, `launchBrowser(`), and holds it for the whole
file. The file's own `openBrowser` / `acquireLock` then answer at once and their `close()` keeps
the turn; the process's exit releases it. `$GRODDLE_BROWSER_TURN_WAIT` (seconds, default 21600)
is how long a file may queue.

## race-buddy.mjs and race-through.mjs: the races, with someone to race

    node tools/qa/race-buddy.mjs --tickets        # a second player for you: it follows you and accepts any race
    node tools/qa/race-through.mjs --out=<folder> [--only=space_race,it_game] [--lose=lava_leap] [--pace=0.4]

- Both are for groddle.localhost only. The buddy's header lists what it answers to in Local chat.
- `race-through` signs up a throwaway player on this checkout's game, buys and uses each ticket at the dispenser, plays it to the
  end by the keys (the eight courses, The Great Hog Haul, Game of Crowns), and saves pictures of each step and `results.json`.
  It checks the winner, the prize, the ticket, the way back, page errors and words left floating, then removes its players.

## online-smoke.mjs: the two-player smoke check

    node tools/qa/online-smoke.mjs --local
    node tools/qa/online-smoke.mjs --live          # prints what it would make, then stops
    node tools/qa/online-smoke.mjs --live --yes    # production: only when Austin asks for it by name

Smoke checks run on groddle.localhost (Austin 2026-11-13). The game has players every day, and a live run's
throwaway "Zz Smoke" players chatting on a street look like real people. After a deploy, check live read-only
(routes, /healthz, build.json, Minn Admin); `--live --yes` is kept for a run Austin asks for.

Two throwaway players meet on one street and check: both get in; Local chat both ways (each waits up to 15 s for the line and records how long it took: a busy server can hold one for seconds, G536); a party
invite, the Party chat in the Chats list and leaving; the save cloud's tooltip; a Reports round trip with a reply
from `/console/` (local only); the Original zoom; no page errors.

- Local players sign up through the site's instant sign-up (`zz-*@groddle.localhost`, so the
  mail lands in Mailpit). The console reply comes from a throwaway administrator, never user 1.
- Live players are held sign-ups verified in the page, with no mail (the skill's "Live QA
  without mail"); SQL goes over the SSH address in `~/.config/groddle/deploy.env`. Live never
  files a report and skips chat and the party when a real player is on the street.
- Everything it made is deleted at the end, after a failure, a timeout or Ctrl-C too: users,
  every `wp_groddle_*` row keyed to them, sign-ups, tickets and their messages, mail_sends,
  usermeta and posts. Two passes, 20 s apart (`--settle`), catch the realtime server's last
  credits. Only this run's addresses and ids above the starting `MAX(ID)` are touched, and
  never users 1 or 54.
- It prints a JSON summary and writes `summary.json` and the shots to `--out` (default a temp
  folder). It exits 0 only when every check passes and the cleanup reads zero.
- `--sweep` removes leftovers of earlier runs (any `zz-smoke-*` address), the kept chat lines and IMs
  included. Local, it also clears chat rows whose user is gone (a QA player removed by hand). Live, it
  only counts those: a real player's removed account looks the same, so deleting them takes `--orphans`.
- `--game=<checkout>/public --ws=ws://127.0.0.1:<port>/ws` (local) runs it against a lane's game files
  and its own test realtime server: the page's socket is piped to that server instead of the shared 8793.

## resize-flash.mjs: does the street flash black when the canvas resizes?

    node tools/qa/resize-flash.mjs                                   # WebKit iPhone 15 Pro, 402x812: open and close a bag
    node tools/qa/resize-flash.mjs --scenario=rotate                 # turn the phone and back
    node tools/qa/resize-flash.mjs --scenario=desktop --engine=chromium   # a computer's window grows and shrinks

WebKit paints a WebGL canvas black for the frame its backing store changes size; the game copies the
street over the canvas for that frame (js/stage-resize.js). The tool screenshots as fast as it can for
900 ms after each change and counts shots whose street is mostly black, and on WebKit it also checks
that every backing store change happened under the copy (`uncovered`, which a slow screenshot cannot
miss). `laggedFrames` counts frames where the canvas changed on-screen size but not its backing store
(Chrome must stay at 0). Exits 1 on a black shot or an uncovered resize. About 40 s under the browser
lock; `--query=resizesplit=0` turns the copy off, `--keep=<dir>` saves the black shots.

## idle-alloc.mjs: how much garbage standing still makes (#1045, R59)

    node tools/qa/idle-alloc.mjs                                              # Oktyabrya at night, 20 s
    node tools/qa/idle-alloc.mjs --query='timedemo=night&meteordemo=shower'   # the starter street in a shower
    node tools/qa/idle-alloc.mjs --query=homedemo=home --sec=15 --out=home.json

Stands still on a street and samples with CDP's heap profiler (collected objects included, so it counts
everything made, not what is left), reading the JS heap every 250 ms to count garbage collections.
Prints MB/s, the heap's low and high, GCs and their spacing, and the allocating sites (a builtin such as
Object.keys charged to the game function that called it). A slower computer feels a high rate as GC
stutter. Serves public/ itself unless given `--port` or `--base`; holds the browser lock about 15 s plus
`--sec`. tests/idle-alloc-budget.test.js keeps Oktyabrya under its budget.
