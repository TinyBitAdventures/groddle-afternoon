#!/usr/bin/env bash
# Deploys a release of the Groddle site to groddleafternoon.com (Kinsta): the game and the Groddle theme
# (groddle-afternoon-site), each at the tag tools/deploy/live.json names. Both are exported from git,
# never copied from a working tree, so nothing uncommitted can ship. Minn Engine and Minn Admin are not
# deployed from here (Austin 2026-11-12): the site updates them itself, the engine through Minn's signed
# releases and Minn Admin through its own updater, so a deploy never pins or rolls them back. The database and wp-config.php are left alone
# (the first deploy, 2026-10-27, imported the database and added MINN_WP_API and GRODDLE_REALTIME_URL).
#
# Kinsta's layout, and why:
# - PHP may only open files under public/ and web/ (open_basedir), so the built game lives in
#   ~/web/game (the site's groddle_static_root option is ../web/game) and the realtime secret in
#   ~/web/realtime.secret (groddle_realtime_secret_file). Each top-level game entry is a symlink
#   in public/, as on groddle.localhost.
# - nginx serves a folder's index.html itself and answers 403 for a folder with none, so every
#   built folder that shadows a published Minn page gets an index.php that hands the
#   request to Minn (index.php wins over index.html there).
# - The game goes up with rsync into a hard-linked copy of the live one (only changed files cross the
#   slow link), then the copies swap, so players never load a half-written game.
#
# Usage: tools/deploy/kinsta.sh [<release json>]   (default: tools/deploy/live.json)
#   GRODDLE_DEPLOY_KEEP="*.png *.jpg"   protect files matching these rsync patterns from deletion in the
#   game for this one deploy (old clients still on the page may ask for them); the next deploy without
#   it removes them.
#   Marking a release (Austin 2026-12-10, R80): "reloadOld": "<game tag>" in the release json names the
#   release that changed data old pages read. build-id.mjs gets it as --reload-before, so build.json
#   carries reloadBefore and open pages built before that release save and reload at their next street
#   change (ordinary releases only offer Update ready). Set it to the game tag being released to mark
#   it; keep it for later releases (pages built since are not touched), so a page asleep through the
#   marked release still reloads. Absent: unmarked. See tools/deploy/build-id.mjs.
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
RELEASE=${1:-$here/tools/deploy/live.json}
# The Kinsta SSH address stays out of the repo: GRODDLE_KINSTA_SSH (user@host) and GRODDLE_KINSTA_PORT,
# from the environment or ~/.config/groddle/deploy.env.
[ -f "$HOME/.config/groddle/deploy.env" ] && . "$HOME/.config/groddle/deploy.env"
HOST=${GRODDLE_KINSTA_SSH:?set GRODDLE_KINSTA_SSH=user@host, or put it in ~/.config/groddle/deploy.env}
PORT=${GRODDLE_KINSTA_PORT:?set GRODDLE_KINSTA_PORT, or put it in ~/.config/groddle/deploy.env}
SSH=(ssh -p "$PORT" -o BatchMode=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=4)
SITE_REPO=${GRODDLE_SITE_DIR:-$(dirname "$here")/groddle-afternoon-site}
AUDIT=$(dirname "$(cd "$here" && pwd -P)")

field() { node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); const v = r[process.argv[2]]; if (!v) process.exit(1); console.log(v);' "$RELEASE" "$1" || { echo "$RELEASE names no $1" >&2; exit 1; }; }
resolve() { git -C "$1" rev-parse --verify --quiet "$2^{commit}" || { echo "$2 is not in $1: tag or fetch it first" >&2; exit 1; }; }
GAME_REF=$(field game); SITE_REF=$(field site)
# Optional (R80): the marked release whose older pages reload at their next street change ('' when none).
RELOAD_OLD=$(node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(typeof r.reloadOld === "string" ? r.reloadOld.trim() : "");' "$RELEASE")
[ -n "$RELOAD_OLD" ] && { resolve "$here" "$RELOAD_OLD" >/dev/null; echo "marked: pages built before game $RELOAD_OLD save and reload at their next street change"; }
game_c=$(resolve "$here" "$GAME_REF"); site_c=$(resolve "$SITE_REPO" "$SITE_REF")
echo "deploying game $GAME_REF, site $SITE_REF"

# The real path: macOS hands out /var/... for /private/var/..., and the build tools only run as main
# when the path they were started by matches their own (they did nothing at all from /var).
# The build copy is several GB: keep it on the main disk, never a RAM-backed /tmp (Austin 2026-11-30;
# a deploy failed with "disk quota exceeded" on a 16 GB tmpfs). GRODDLE_DEPLOY_TMP overrides.
tmp_root="${GRODDLE_DEPLOY_TMP:-$HOME/.cache/groddle/tmp}"
mkdir -p "$tmp_root"
work=$(cd "$(mktemp -d "$tmp_root/deploy.XXXXXX")" && pwd -P)
trap 'git -C "$here" worktree remove --force "$work/game" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

echo "1/6 export and build"
mkdir -p "$work/site"
git -C "$SITE_REPO" archive "$site_c" | tar -x -C "$work/site"
git -C "$here" worktree add --detach --quiet "$work/game" "$game_c"
# The restoration and catalog builds read the original sources and the research inventory beside the game.
for d in glitch-GameServerJS streets glitch-client glitch-items glitch-overlays research; do [ -e "$AUDIT/$d" ] && ln -s "$AUDIT/$d" "$work/$d"; done
ln -s "$here/node_modules" "$work/game/node_modules"
# The history the Numbers page reads counts the site and server commits too, at the tags this release names (the
# export has no sibling clones, so it is pointed at the real ones, as the Code page below is).
(cd "$work/game" && GRODDLE_SERVER_DIR=${GRODDLE_SERVER_DIR:-$AUDIT/groddle-afternoon-server} GRODDLE_SITE_DIR="$SITE_REPO" \
  node tools/build-restoration.mjs --release="$RELEASE" >/dev/null)
[ "$(git -C "$work/game" status --porcelain -- public/restoration/history.json)" ] || echo "note: the restoration history was already current"
# The Code page measures the repos at the tags this release names (the tagged copy describes the one before).
# It reads the other two repos through git at their tags, so it is pointed at the real clones (the export has no .git).
GRODDLE_SERVER_DIR=${GRODDLE_SERVER_DIR:-$AUDIT/groddle-afternoon-server} GRODDLE_SITE_DIR="$SITE_REPO" \
  node "$work/game/tools/codebase/build-data.mjs" --release="$RELEASE" --out="$work/game/public/codebase/data.json"
# Content keys for every data and art URL (js/data-urls.js), rebuilt after the builds above so the restoration
# and Code data get keys too: a file changed since the last deploy gets a URL Kinsta's CDN has never cached.
(cd "$work/game" && node tools/data-versions/build.mjs --built) || { echo "the data keys were not built" >&2; exit 1; }
# Content keys for every module, script and style sheet (tools/module-keys), after the data keys: the style
# sheets' url() keys are part of their text. A tagged commit is already current; this only guards it.
(cd "$work/game" && node tools/module-keys/build.mjs) || { echo "the module keys were not built" >&2; exit 1; }
# The header menu is content on the live site (Minn Admin, Design, Navigation): write the live one in.
"${SSH[@]}" "$HOST" 'cd ~/public && wp post list --post_type=wp_navigation --post_status=publish --fields=ID,post_date --format=json' > "$work/menus.json"
menu=$(node -e 'const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8") || "[]"); m.sort((a, b) => (a.post_date === b.post_date ? b.ID - a.ID : (a.post_date < b.post_date ? 1 : -1))); console.log(m[0]?.ID || "");' "$work/menus.json")
if [ -n "$menu" ]; then
	"${SSH[@]}" "$HOST" "cd ~/public && wp post get $menu --field=post_content" > "$work/menu.html"
	nav=$(node "$work/game/tools/site-nav/apply.mjs" --game="$work/game/public" --menu="$work/menu.html")
	echo "$nav"
	case "$nav" in "site nav:"*) ;; *) echo "the menu was not written into the built pages" >&2; exit 1;; esac
fi
GAME="$work/game/public"
# The home page's numbers as of this build, so they read true before landing.js fills them (tools/deploy/landing-stats.mjs).
node "$work/game/tools/deploy/landing-stats.mjs" "$GAME" || { echo "the home page numbers were not written" >&2; exit 1; }
# Fathom analytics on the static game pages; the theme carries it for the pages Minn renders (tools/deploy/fathom.mjs).
node "$work/game/tools/deploy/fathom.mjs" "$GAME" || { echo "fathom was not added to the built pages" >&2; exit 1; }
# Link previews (Open Graph and Twitter cards) on the static game pages; the theme adds them to Minn's pages (tools/deploy/social.mjs).
node "$work/game/tools/deploy/social.mjs" "$GAME" || { echo "social tags were not added to the built pages" >&2; exit 1; }
# The build id (tools/deploy/build-id.mjs), last of the page edits: each play page's own stamp and play/build.json,
# which open games fetch (uncached, ?t= buster) to offer Update ready. A new id whenever any content key changed.
node "$work/game/tools/deploy/build-id.mjs" "$GAME" --version="$GAME_REF" ${RELOAD_OLD:+--reload-before="$RELOAD_OLD"} || { echo "the build id was not written" >&2; exit 1; }

echo "2/6 the theme"
rsync -rlc --delete -e "${SSH[*]}" "$work/site/" "$HOST:public/wp-content/themes/groddle/"

echo "3/6 the game (changed files only)"
"${SSH[@]}" "$HOST" 'rm -rf ~/web/game.next && cp -al ~/web/game ~/web/game.next'
keep=(); read -ra keep_pats <<< "${GRODDLE_DEPLOY_KEEP:-}"   # read -a: patterns stay unglobbed
for pat in "${keep_pats[@]+"${keep_pats[@]}"}"; do keep+=(--filter="protect $pat"); done
[ ${#keep[@]} -gt 0 ] && echo "keeping files that left the game: ${GRODDLE_DEPLOY_KEEP}"
rsync -rlc --delete --exclude index.php "${keep[@]+"${keep[@]}"}" --timeout=120 -e "${SSH[*]}" "$GAME/" "$HOST:web/game.next/"
"${SSH[@]}" "$HOST" 'rm -rf ~/web/game.old && mv ~/web/game ~/web/game.old && mv ~/web/game.next ~/web/game && rm -rf ~/web/game.old'

echo "4/6 links, shims"
links=$(cd "$GAME" && ls -A | tr "\n" " ")
"${SSH[@]}" "$HOST" "bash -s" <<REMOTE
set -e
cd ~/public
for n in $links; do
	[ "\$n" = index.html ] && continue
	if [ -e "\$n" ] && [ ! -L "\$n" ]; then echo "kept \$n (not a link)"; continue; fi
	ln -sfn "../web/game/\$n" "\$n"
done
# Links whose entry left the game go.
for l in *; do
	if [ -L "\$l" ] && [ ! -e "\$l" ]; then case "\$(readlink "\$l")" in ../web/game/*) rm "\$l";; esac; fi
done
find ~/web/game -mindepth 2 -name index.php -delete
shim='<?php
// Kinsta serves a folder index itself: hand this folder'"'"'s address to Minn (tools/deploy/kinsta.sh writes this).
require \$_SERVER["DOCUMENT_ROOT"] . "/index.php";'
n=0
# A child page's folder is its parents' slugs and its own (restoration/maps), up to three levels deep.
wp db query "SELECT p.post_type, CONCAT_WS('/', NULLIF(g2.post_name, ''), NULLIF(g1.post_name, ''), p.post_name) FROM wp_posts p LEFT JOIN wp_posts g1 ON g1.ID = p.post_parent AND p.post_type = 'page' LEFT JOIN wp_posts g2 ON g2.ID = g1.post_parent WHERE p.post_status='publish' AND p.post_type IN ('page','post')" --skip-column-names > /tmp/groddle-paths.txt
while read -r type slug; do
	[ "\$type" = post ] && p="changelog/\$slug" || p="\$slug"
	[ -d ~/web/game/\$p ] && { printf '%s\n' "\$shim" > ~/web/game/\$p/index.php; n=\$((n+1)); }
done < /tmp/groddle-paths.txt
rm -f /tmp/groddle-paths.txt
# changelog/ holds only a stylesheet now, and its address leads to Early beginnings (the site's BeginningsPage).
[ -d ~/web/game/changelog ] && { printf '%s\n' "\$shim" > ~/web/game/changelog/index.php; n=\$((n+1)); }
echo "shims: \$n"
echo "\$(date -u +%FT%TZ) game $GAME_REF site $SITE_REF" >> ~/private/deploys.log
REMOTE

# G335 slice 4 (Austin 2026-10-28): users 1 and 54 (the developer's and the reviewer's characters) start the
# multiplayer ledger at a new player's zero, not from their saves (site src/Ledger.php, option
# groddle_ledger_start_empty). Idempotent: a ledger already put back to zero ("zeroed") is never zeroed again.
START_EMPTY=${GRODDLE_LEDGER_START_EMPTY:-1,54}
case "$START_EMPTY" in *[!0-9,]*) echo "GRODDLE_LEDGER_START_EMPTY must be ids and commas" >&2; exit 1;; esac
"${SSH[@]}" "$HOST" "cd ~/public && wp db query \"INSERT INTO wp_options (option_name, option_value, autoload) VALUES ('groddle_ledger_start_empty', '$START_EMPTY', 'off') ON DUPLICATE KEY UPDATE option_value = VALUES(option_value)\""
echo "ledger: users $START_EMPTY start at a new player's zero"

echo "5/6 cache"
"${SSH[@]}" "$HOST" 'cd ~/public && wp cache flush' | tail -1

echo "6/6 check"
# /items/ moved to /encyclopedia/items/ (2026-11-02) and /changelog/ to /early-beginnings/ (2026-12-30): the old addresses answer 301.
for p in / /play/ /play/online/ /play/build.json /restoration/ /early-beginnings/ /changelog/ /musicblocks/ /encyclopedia/ /encyclopedia/items/ /guide/ /items/ /items/apple/ /wp-json/groddle/v1/me; do
	printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' "https://groddleafternoon.com$p?deploy=$RANDOM")" "$p"
done

# Idea List (Austin 2026-12-30): mark ideas linked to this release as built with its version in Cove,
# then publish the refreshed Idea List to live so /chat/idea-list/ never falls behind a release.
if [ "${GRODDLE_SKIP_IDEA_LIST:-0}" != "1" ]; then
	echo "idea list"
	COVE_PUBLIC="${GRODDLE_COVE_PUBLIC:-$HOME/Cove/Sites/groddle.localhost/public}"
	if [ -f "$AUDIT/tools/report-ledger/rl.py" ] && [ -f "$COVE_PUBLIC/wp-content/themes/groddle/bin/explainer.php" ]; then
		python3 "$AUDIT/tools/report-ledger/rl.py" release-ideas --release "$GAME_REF" --by deploy --go || echo "warning: rl.py release-ideas failed; update Cove ideas manually" >&2
	fi
	if [ -f "$COVE_PUBLIC/wp-content/themes/groddle/bin/idea-list.php" ] && [ -f "$HOME/.config/groddle/live-api.env" ]; then
		(cd "$COVE_PUBLIC" && wp eval-file wp-content/themes/groddle/bin/idea-list.php publish to=live "live=$GAME_REF") || echo "warning: idea-list publish to=live failed (fix missing/refused words and rerun idea-list.php publish to=live)" >&2
	fi
fi
