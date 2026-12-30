#!/usr/bin/env python3.11
"""Street decos the streets place but the game never shipped, recovered from Tiny Speck's SWFs (G431).

A deco the renderer cannot find in public/assets/decos/manifest.json (and that has no DECO_TWINS
stand-in, js/street-render.js) is skipped: whatever sat behind it shows through (G427: the sky
through the gaps of The Great Hole to Ix's dirt, because ug_exface3 was missing). Most of those
decos are embedded in the street bundles of tinyspeck/glitch-locations (CC0; FFDec reads the SWFs,
never runs them), the same bytes the client loaded (DecoByteLoader).

Source rule for the frame: the client shows a placed deco stopped on its first frame unless the
placement is flagged animated (DecoRenderer.as 301-305: MCUtil.recursiveGotoAndStop(decoAsset, 0),
else recursivePlay). The imported street JSON keeps no animated flag, so frame 1 is what the
streets drew; multi-frame SWFs are listed in recovered.json (root_frames / sprite_frames).

Which copy: the bundle that places the deco most (tools/deco-audit placements), else any bundle,
else source/<set>/<name>.swf. Copies in other bundles that differ are listed as variants.

Output: assets-src/decos/groddle/<name>.png, FFDec frame 1 at zoom 2 (the 2x size every source PNG
has: the stage at 2 px per world px), the manifest entry, and the row in recovered.json. Then
tools/deco-audit scores it (audit --only) and build.py / sharp.py make the shipped files as for
every other deco.

Usage (python3.11 has numpy + Pillow; FFDec needs Java 21):
  python3.11 -I tools/deco-pipeline/recover.py --list                 (what is missing, and from where)
  python3.11 -I tools/deco-pipeline/recover.py --work <scratch> [--only a,b] [--batch 40]
  python3.11 -I tools/deco-pipeline/recover.py --check                (no rendering; exit 1 on any problem)
Then, for the recovered names:
  python3.11 -I tools/deco-pipeline/recover.py --audit --work <scratch>   (scores them into report.json)
  python3.11 -I tools/deco-pipeline/build.py --work <scratch> --only <names>
  python3.11 -I tools/deco-pipeline/sharp.py --work <scratch> --only <names>   (those --measure lists)
"""
import argparse, collections, hashlib, json, os, shutil, sys, time, types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, HERE)
import build  # noqa: E402
import sharp  # noqa: E402
audit = build.audit

SRC = build.SRC
MANIFEST = build.MANIFEST
PUBLIC = build.PUBLIC
RECOVERED = os.path.join(HERE, 'recovered.json')
MISSING_JSON = os.path.join(PUBLIC, 'assets', 'streets', 'missing-decos.json')
MISSING_TXT = os.path.join(PUBLIC, 'assets', 'decos', '_missing_now.txt')
ZOOM = 2

# Left missing on purpose (each still listed in missing-decos.json):
HELD = {
    # bubble_test and stars_fade (animated on every or all but one placement) were held here until
    # G435 made the renderer play animated placements (tools/deco-pipeline/animate.py): their frame 1
    # is the still those placements start from.
    # A photograph of a real person, a designer placeholder on the dev street unnnn only. CUTS below
    # ships its frame alone, which js/street-render.js DECO_TWINS draws in its place.
    'rook_hall_placeholder_painting': 'a photo of a real person (placeholder on unnnn); a product call',
}


def _cut_placeholder_painting(text):
    """rook_hall_placeholder_painting with its photograph and its plaque words taken out (ours,
    Austin 2026-11-25): the photo is DefineBitsJPEG3 character 2, the only clipped bitmap fill of
    shape 3 (the 400 x 244 window); the words are the two glyph colours of shape 18, the plaque
    (light emboss 249,236,186 and dark letters 81,67,31), made fully transparent. The wood frame
    (textures 1 and 9), its shadows, twine and the blank brass plaque stay Tiny Speck's own."""
    import re
    text, jpeg = re.subn(r'\s*<item type="DefineBitsJPEG3Tag" [^>]*characterID="2" [^>]*/>', '', text)
    i = text.index('shapeId="3"')
    j = text.index('<item type="PlaceObject2Tag" characterId="3"', i)
    shape, fill = re.subn(r'fillStyle1="2"', 'fillStyle1="0"', text[i:j], count=1)
    shape, ref = re.subn(r'bitmapId="2"', 'bitmapId="65535"', shape)
    text = text[:i] + shape + text[j:]
    if (jpeg, fill, ref) != (1, 1, 1) or 'characterID="2"' in text or 'bitmapId="2"' in text:
        raise SystemExit(f'rook_hall_placeholder_painting: photo not found as expected ({jpeg}, {fill}, {ref})')
    i = text.index('shapeId="18"')
    j = text.index('<item type="PlaceObject2Tag" characterId="18"', i)
    shape, words = re.subn(r'(<color type="RGBA" )alpha="255"( blue="(?:186" green="236" red="249|31" green="67" red="81)"/>)',
                           r'\1alpha="0"\2', text[i:j])
    if words != 72:  # 72 glyph fills: the title and the artist's name, each letter twice
        raise SystemExit(f'rook_hall_placeholder_painting: expected 72 plaque glyph fills, found {words}')
    return text[:i] + shape + text[j:]


# Cuts of ours: a placed deco's own SWF with a piece taken out, shipped under a new name that
# js/street-render.js DECO_TWINS draws where the streets place the original. name -> source deco,
# its bundle, the source SWF's sha (a different copy fails), what the cut is, and the XML edit.
CUTS = {
    'rook_hall_placeholder_painting_frame': {
        'from': 'rook_hall_placeholder_painting', 'bundle': 'firebog.swf', 'swf_sha': '40ea649d70d127ec',
        'cut': "unnnn's painting frame, empty: its photo of a real person and the plaque's words taken out (ours)",
        'edit': _cut_placeholder_painting,
    },
}


def cut_swf(work, name, index):
    """Write the cut's SWF to the work dir (FFDec swf2xml, edit, xml2swf on a copy; data only, never run)."""
    c = CUTS[name]
    src = audit.bundled_swf(work, c['bundle'], c['from'], index)
    if sha(src)[:16] != c['swf_sha']:
        raise SystemExit(f"{name}: {c['bundle']}#{c['from']} is not the copy the cut was made for")
    d = os.path.join(work, 'cut', name)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    xml = os.path.join(d, 'deco.xml')
    build.ffdec('-swf2xml', src, xml)
    open(os.path.join(d, 'cut.xml'), 'w', encoding='utf-8').write(c['edit'](open(xml, encoding='utf-8').read()))
    out = os.path.join(d, name + '.swf')
    build.ffdec('-xml2swf', os.path.join(d, 'cut.xml'), out)
    os.remove(xml)
    if not os.path.exists(out):
        raise SystemExit(f'{name}: xml2swf failed')
    return src, out


# Decos no archived street places, for rooms the remake rebuilds because their location is lost.
# The Bureaucratic Hall interiors (LIF101O8CDQ1AMU, LDOCV86VHCD245F, LIF2E3LVGK82J7Q) are not in the
# locations dump, but their art is: every piece below is embedded in bldg_int_bhall.swf, the hall's
# own bundle. game.js drawBureaucraticHall places them (the placement is ours).
SCENE_DECOS = {
    'bureaucratic_hall_bg': 'the whole hall: desk room, waiting wall with its chairs, counter opening',
    'sign_waiting_area': 'the WAITING AREA plaque',
    'bureaucratic_hall_waitingroom_1': 'the waiting-room pictogram (a seated figure and a clock)',
    'bureaucratic_hall_sign_wait_1': 'the PLEASE WAIT HERE FOR THE NEXT AVAILABLE AGENT stand',
    'bureaucratic_hall_sign_1': 'the Department of Administrative Affairs, Ministry of Departments lettering',
}
# The new-player tutorial's three instance templates (newxp_intro LIFBFC7TDJ535UL, newxp_training1
# LIFBLMAVDJ53NP1, newxp_training2 LIFD0KCDEJ53L7K) are not in the locations dump either. Their art
# is embedded in newxp_cloud.swf, the bundle that carries the Cloud Level and the newxpblack
# training rooms. js/features/newxp-feature.js places them (placement rebuilt from the recording
# K2q5GXruLvE and the Snaps of Cloud Intro and TR1; see js/newxp.js CLOUD_WORDS).
_NEWXP_WORDS = ('the eleven giants who thought and sang imagined everything into existence_ellipses ellipses these '
                'are sometimes lucky enough to imagine someone like you_period you have your own imagination_comma '
                'can help grow shape this world_period lets go_exclamation').split()
SCENE_DECOS.update({f'newxptext_{w}': f'the Cloud Level word {w.replace("_", " ")} (white lettering)' for w in _NEWXP_WORDS})
SCENE_DECOS.update({f'newxp_glitchlogo_stone_{c}_01a': f'the stone letter {c} of the Cloud Level Glitch logo' for c in 'glitch'})
SCENE_DECOS.update({n: 'the same stone letter, unlit (it lightens as you land)' for n in (
    'newxp_glitchlogo_stone_g_dark01a', 'newxp_glitchlogo_stone_l_dark_01a', 'newxp_glitchlogo_stone_i_dark_01a',
    'newxp_glitchlogo_stone_t_dark_01a', 'newxp_glitchlogo_stone_c_dark_01a', 'newxp_glitchlogo_stone_h_dark_01a')})
SCENE_DECOS.update({
    'newxp_clicktopull_arrow': 'the click to pull arrow under the Cloud Level chain',
    'newxp_t1_striations_bg_01a': 'Training Level One: the sky and green ground above the shaft',
    'newxp_t1_striations_middleplus_01a': 'Training Level One: the green lip of the hole',
    'newxp_t1_striations_01a': 'Training Level One: the striped shaft you fall down',
    'newxp_t1_striations_sun_01a': 'Training Level One: the sun over the hole',
    'floatingplatform_blue_small_01a_newxpblack': 'a blue floating platform',
    'floatingplatform_blue_medium_01a_newxpblack': 'a blue floating platform',
    'floatingplatform_green_small_01a_newxpblack': 'a green floating platform',
    'floatingplatform_green_medium_01a_newxpblack': 'a green floating platform (the top of Training Level One, the Egg Plant ledge)',
    'floatingplatform_red_small_01a_newxpblack': 'a red floating platform',
    'floatingplatform_red_medium_01a_newxpblack': 'a red floating platform (the Magic Rock ledge)',
    'floatingplatform_yellow_small_01a_newxpblack': 'a yellow floating platform',
    'floatingplatform_yellow_medium_01a_newxpblack': 'a yellow floating platform',
    'ladder_starry_1a_newxpblack': 'the starry ladder up to the top of Training Level One',
    'groundstars_bg1_01a_newxpblack': 'the star field, far row',
    'groundstars_bg2_01a_newxpblack': 'the star field, far row',
    'groundstars_middleback_01a_newxpblack': 'the star field, behind the walking line',
    'groundstars_middleplus_01a_newxpblack': 'the star field, in front of the walking line',
    'newxpblack_wallcover_middle_01a': 'the dark wall of Training Level Two',
    'newxpblack_tube_metal_01a_front': 'the holey tube over a home street style station',
    'newxpblack_tube_metal_01a_back': 'the back of the holey tube',
    'newxpblack_target_01a': 'the target ring under a style tube',
    'newxpblack_target_01b': 'the target ring under a style tube',
    'newxpblack_target_01c': 'the target ring under a style tube',
    'newxpblack_choosestreetstyle_meadow': 'the Meadow style picture',
    'newxpblack_choosestreetstyle_firebog': 'the Firebog style picture',
    'newxpblack_choosestreetstyle_uralia': 'the Uralia style picture',
    'newxpblack_choosestreetstyle_blueprint_meadow': 'the CHOOSE MEADOW STYLE board',
    'newxpblack_choosestreetstyle_blueprint_firebog': 'the CHOOSE FIREBOG STYLE board',
    'newxpblack_choosestreetstyle_blueprint_uralia': 'the CHOOSE URALIA STYLE board',
    'newxpblack_choosestreetstyle_pole': 'the pole a style picture stands on',
    'newxp_homestreetchoosingfacilitysign': 'the Home Street Choosing Facility plaque',
    'homestreetstyle_sign_large_newxpblack': 'the hanging HOME STREET STYLE sign',
    'sign_t2streetstyle_newxp': 'the Go talk to your Magic Rock sign',
})
# Mental Block 1 and 2 (LIF3NLRNBBA3HD2, LIFE2JAV2FC3TPI) are lost; players' snaps (113711, 114019, reference
# only) end each level at the newxpblack striped arch door, source/newxp/door_asset_striped_01a_newxpblack.swf.
# js/quest-rooms/mental-block.js places it (G962).
SCENE_DECOS.update({
    'door_asset_striped_01a_newxpblack': 'the blue-grey striped arch door at the end of Mental Block 1 and 2',
})
# An Autumn Day's four memory rooms (LUVCCQSMDIB3HOI and its three feelings) are lost; their decos are
# in quest01.swf. js/quest-rooms/an-autumn-day.js places the bench (the falling leaves and the girl play:
# tools/deco-pipeline/animate.py SCENE_ANIMATED).
SCENE_DECOS.update({
    'bench_01_anautumnsday': 'the black park bench of every An Autumn Day room',
})
# The race streets are lost (none of config_prod.js shared_instances.race.locations is in the dump); the
# finish gate's three pieces are in groddle1.swf (byte-identical copies in quest02.swf and, as
# arbito_finishline_bar_*, in arbito1.swf). js/race-render.js stands them at every finish.
SCENE_DECOS.update({
    'groddle_finishline_bar_back': 'the far finish post (behind the racers)',
    'groddle_finishline_bar_middle': 'the red and white bar across the finish',
    'groddle_finishline_bar_close': 'the near finish post (in front of the racers)',
})
# The Penalty Box (template LUVGFS2RQI63N49, lost): Little Poundcake's Snap of it (research/wayback/raw/
# snaps/penalty_box/, reference only) shows a grassy ledge under the cell's mud floor and a bark trunk
# behind the bars at the right, its roots under the "knock it off!" sign; both are groddle1.swf decos.
# js/quest-rooms/penalty.js.
SCENE_DECOS.update({
    'penaltybox_base_grass': 'the grassy ledge under the Penalty Box floor',
    'penaltybox_trunk': 'the bark trunk at the right of the Penalty Box cell',
})
# Apartments (Austin 2026-11-29): the reopened towers' hall doors are Tiny Speck's apartment door
# (source/groddle and source/apartment_interior door_asset_apartment_pol.swf, in groddle1.swf and
# bldg_int_apt.swf), its For Sale `sign` and number `plate` on it (DoorView.as 228-235). No archived
# street places it: the apartment hall templates are lost. tools/build-tower-floors.mjs lays it.
SCENE_DECOS.update({
    'door_asset_apartment_pol': 'the apartment door on a reopened tower floor (js/quarter.js apartments)',
})
# The three Enchanted Forests (Grimssea Hollow LDODG1KQLOS2GNO, Afar Cleft LDOLMQFMNOS24AJ, Magha Pleat
# LUVNMB7AOOS28EK) are lost; their own deco set is enchant_tree.swf (the et1 decos), and the Glitch
# Tribute Blog panoramas (johnexploresur.tumblr.com posts 54865968635, 48940157335, 52343141868;
# reference only) show these three pieces no archived street places. js/enchanted-forests.js lays them.
SCENE_DECOS.update({
    'door_asset_woodtreedoor_01a_et1': 'the arched wooden door out of an Enchanted Forest',
    'tree_floor_stump_01a_et1': 'the root stump on the floor or a shelf of an Enchanted Forest',
    'tree_cracklight_01b_et1': 'a lit crack in the trunk wall with a short beam',
})
# The apartment itself (Austin 2026-11-30): Apt Suite (template LCR13BOJ0PK1E46) is lost, but its whole
# backdrop is one deco in bldg_int_apt.swf: the balcony with its railing and bed, the balcony door, the
# plaster room, the bulb on its wire and the light switch (the 2011 render research/wayback/raw/
# street-images/june-2010-pols/LCR13BOJ0PK1E46_main_1304980882.jpg, reference only). js/apartment.js lays it.
SCENE_DECOS.update({
    'apartment_room': 'the Apt Suite backdrop: balcony, its door, the room, the bulb and the switch (js/apartment.js)',
})
# Isalan Interval Quarter (Austin 2026-12-04, I208): Alakol's quarter templates (alakol_01..03,
# inc_data_pols_prod.js quarter_templates) are lost, but its five house exteriors are not: the
# door_asset_alakol_1..5 decos of pol_ext_alakol.swf (the Alakol Large and Medium POL types 41-45, the
# white modern houses the Glitchen wiki's picture of Isalan Interval Quarter shows), their For Sale
# `sign` on each. No archived street places them. js/quarter.js lays them on the block.
SCENE_DECOS.update({f'door_asset_alakol_{i}': 'an Alakol house on Isalan Interval Quarter (js/quarter.js)' for i in range(1, 6)})
# The treehouse (Austin 2026-12-05, I370): Glitch's Groddle Forest treehouses gf01..gf09 (inc_data_pols_prod.js
# 178-274, 4,000 currants, all one inside, template GF_POL LLI1811ADFH1232, lost). Their nine door decos of
# pol_ext_forest.swf carry the For Sale `sign` on the root timeline as the meadow houses do; the round log room
# is treehouse_interior_01 (pol_int_forest.swf) and its way out door_asset_treehouse_interior (groddle1.swf).
# No archived street places them (the forest quarters are lost). js/treehouse.js lays them.
SCENE_DECOS.update({f'door_asset_treehouse_{i:02d}': f'treehouse gf{i:02d} on its trunk (js/treehouse.js)' for i in range(1, 10)})
# Restored apartment towers (Austin 2026-12-12, lane apttower: "Make restoring the tower a street project").
# Until 2012-05-10 (every abandoned_apt_* placement on Gregarious Grange, Sabudana Drama and the other tower
# streets carries that date) the towers stood clean: the 2011-07 render of Gregarious Grange
# (research/wayback/raw/street-images/groddle-meadow/LLI32G3NUTD100I_main_1311272441.jpg, reference only)
# shows the plastered base with its arched door and upper floors stacked on it. Those pieces are
# source/apartment_exterior apartment_exterior.swf, apartment_topper_1.swf and door_asset_apartment_exterior.swf;
# no archived street places them any more. js/apartment-tower-restore.js lays them once a tower is restored.
SCENE_DECOS.update({
    'apartment_exterior': 'a restored apartment tower: its ground floor, front arch and first two floors (js/apartment-tower-restore.js)',
    'apartment_topper_1': 'a restored apartment tower: one more floor stacked on top (js/apartment-tower-restore.js)',
    'door_asset_apartment_exterior': 'a restored apartment tower\'s round-window front door (js/apartment-tower-restore.js)',
})
SCENE_DECOS.update({
    'treehouse_interior_01':'the treehouse room: the round log room, its deck and the shelf under it (js/treehouse.js)',
    'door_asset_treehouse_interior': 'the treehouse room\'s door out (js/treehouse.js)',
})
# The Large Alakol Model Home (I441, LHV38BSD7G32CMQ): its location file is lost, but every piece the saved full-street
# pictures show is in source/homes_alakol (sofa, chair, table and ottoman too). js/model-home.js lays them where the
# pictures do.
SCENE_DECOS.update({
    'alakol_house_base_large_1': 'the main floor of the Large Alakol Model Home: floor, big window and roof slab (js/model-home.js)',
    'alakol_house_base_small_1': 'the same for its top floor (js/model-home.js)',
    'alakol_house_balcony': 'its balcony (js/model-home.js)',
    'alakol_house_garden_bed': 'its roof garden: two beds and the paving between (js/model-home.js)',
    'alakol_house_walls_large': 'the main floor\'s inside walls (js/model-home.js)',
    'alakol_house_walls_small': 'the top floor\'s inside walls (js/model-home.js)',
    'alakol_house_walls_bottom': 'the ground floor under the house (js/model-home.js)',
    'alakol_house_beam': 'a steel beam from the cliff to the main floor (js/model-home.js)',
    'alakol_house_stepping_stones': 'the stones at the ground floor door (js/model-home.js)',
    'alakol_house_animal_pen': 'the animal pen\'s back rail and ground (js/model-home.js)',
    'alakol_house_animal_pen_middleplus': 'the animal pen\'s front rail (js/model-home.js)',
    'pillar_back': 'a stone pillar, the far one (js/model-home.js)',
    'pillar_front_for_large': 'a stone pillar, the near one (js/model-home.js)',
    'door_asset_alakol_stairs_down_1': 'a stairs door, going down (js/model-home.js)',
    'door_asset_alakol_stairs_up_1': 'a stairs door, going up (js/model-home.js)',
    'door_asset_main_entrance': 'the glass front doors in the cliff (js/model-home.js)',
    'placeholder_storage': 'the storage doors on the ground floor (js/model-home.js)',
    'placeholder_trophycase': 'the shelf over the cubes (js/model-home.js)',
    'deco_alakol_sofa': 'the model home\'s sofa (js/model-home.js)',
    'deco_ottoman_1': 'its ottoman (js/model-home.js)',
    'deco_cubes_case': 'its four white cubes (js/model-home.js)',
    'deco_lawn_chair_1': 'the roof garden\'s chair (js/model-home.js)',
    'deco_lawn_table_1': 'the roof garden\'s table (js/model-home.js)',
    # The Medium one's two of its own (LHV3O6D3AG32NTH): the rest of its house is the Large one's pieces.
    'alakol_house_balcony_extension_middle': 'the wider balcony of the Medium Alakol Model Home (js/model-home.js)',
    'alakol_house_base_large_wall_for_door': 'its wall round the glass front doors (js/model-home.js)',
})
# The Groddle Heights Model Home (LCR16D52TSL1BSH) and the Medium Aranna one share a single room deco of Tiny Speck's
# (pol_int_heights.swf); the wood door is also the open caves' (Andra, Aranna).
SCENE_DECOS.update({
    'heights_house_interior': 'the ladder room of the Groddle Heights and Medium Aranna Model Homes: room, hilltop and ladder (js/model-home.js)',
    'heights_house_interior_laddercover': 'the turf in front of that ladder\'s hole (js/model-home.js)',
    'door_asset_heights_interior': 'the wood door out of the cave homes (js/model-home.js)',
    'heights_openhouse_sign': 'the Open House sign of the Heights homes, by their doors (js/model-home.js)',
})
# The Groddle Meadow cottages (js/model-home.js): each house, its furniture painted in, is one deco of corey3.swf (also in
# source/corey_misc). Which deco is which of the fifteen templates was read off the whole-street pictures and the houses'
# outsides (door_asset_house_<size>_0<n>, which carry the same motifs).
SCENE_DECOS.update({
    'house_small_05': 'the inside of Small Meadow Cottage 1: marble hall with a tree trunk fireplace, wood room with a bistro table (js/model-home.js)',
    'house_small_01': 'the inside of Small Meadow Cottage 2: a cardboard box house, FRAGILE sign and orange couch (js/model-home.js)',
    'house_small_03': 'the inside of Small Meadow Cottage 3: a snow house: moon lamp, bear chair, bunny table (js/model-home.js)',
    'house_small_02': 'the inside of Small Meadow Cottage 4: a green hall and a rook room (js/model-home.js)',
    'house_small_04': 'the inside of Small Meadow Cottage 5: the vegetable house: orange table, watermelon stools (js/model-home.js)',
    'house_medium_05': 'the inside of Medium Meadow Cottage 1: a fifties diner: jukebox, check floor, polka dot couch (js/model-home.js)',
    'house_medium_03': 'the inside of Medium Meadow Cottage 2: a sixties flat: globe lamps, bowl and egg chairs (js/model-home.js)',
    'house_medium_04': 'the inside of Medium Meadow Cottage 3: the video game house, the Testers\' Lab only (js/model-home.js)',
    'house_medium_01': 'the inside of Medium Meadow Cottage 4: a beach house: palms and a hammock (js/model-home.js)',
    'house_medium_02': 'the inside of Medium Meadow Cottage 5: a haunted house: tombstone seat and red chaise (js/model-home.js)',
    'house_large_04': 'the inside of Large Meadow Cottage 1: an art gallery and a studio with an easel (js/model-home.js)',
    'house_large_02': 'the inside of Large Meadow Cottage 2: a green sitting room and a red room with a folding screen (js/model-home.js)',
    'house_large_03': 'the inside of Large Meadow Cottage 3: a pink parlour and a red dining room (js/model-home.js)',
    'house_large_05': 'the inside of Large Meadow Cottage 4: the arcade house, the Testers\' Lab only (js/model-home.js)',
    'house_large_01': 'the inside of Large Meadow Cottage 5: a garden house: melon table, carrot and corn rugs (js/model-home.js)',
    'door_asset_house01': 'the wood door in every Meadow Cottage\'s side wall (js/model-home.js)',
    'house_step_plant': 'the reeds at a Meadow Cottage\'s doorstep (js/model-home.js)',
})

# Shimla Mirch Bottletree Apartments (Austin 2026-12-15, #1324 / #1328): Froughtful Villa Apartments
# (built from Tiny Speck's archived SM Apartment 01 template GCR18H2DTFS17FB) uses Tiny Speck's
# bottletree apartment door (source/firebog/door_asset_bottletree_apartment.swf, with its stitched For
# Sale `sign` and tree-ring number `plate` with digit_0..digit_9) and Shimla Mirch wooden apartment sign
# (source/firebog/sign_apartment_shimla.swf) on Froughtful Fen.
SCENE_DECOS.update({
    'door_asset_bottletree_apartment': 'the bottletree apartment door in Froughtful Villa Apartments (js/quarter.js)',
    'sign_apartment_shimla': 'the Shimla Mirch wooden apartment signboard on Froughtful Fen (js/quarter.js)',
})


# Rooms and races measured from players' pictures (tools/room-pieces, 2026-12-29): their streets are lost, their pieces are not.
SCENE_DECOS.update({
    'arrow_ground': 'measured in Fireflex 3000 Lab',
    'ceiling_far': 'measured in Fireflex 3000 Lab',
    'cloud_close': 'measured in Fireflex 3000 Lab',
    'cloud_distant': 'measured in Fireflex 3000 Lab',
    'cloud_small2': 'measured in Fireflex 3000 Lab',
    'crack': 'measured in Fireflex 3000 Lab',
    'doorway1': 'measured in Fireflex 3000 Lab',
    'ground_slice': 'measured in Fireflex 3000 Lab',
    'platform': 'measured in Fireflex 3000 Lab',
    'poster_alph': 'measured in Fireflex 3000 Lab (NOT the coU render, whose crown is lost: the right art is public/assets/sprites/quest-rooms/firefly_lab/poster_alph@2x.webp)',
    'silhouette1': 'measured in Fireflex 3000 Lab',
    'silhouette2': 'measured in Fireflex 3000 Lab',
    'arbito_flower_2': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'headroom_optic2': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'headroom_optic_1': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'headroom_optic_eye': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'headroom_optic_pupil': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'numberjumble': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'numberjumble2': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'ramp_3_headroom': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol1': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol2': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol3': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol5': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol6': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol7': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol8': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'symbol9': 'measured in You Feel Woooooozy (drawn large: needs a sharp copy)',
    'cliff_face_roof_01a_al1': 'measured in Waterfall Climb',
    'tree_01': 'measured in An Autumn Day (the tall black trunk)',
    'light_shafts_orange': 'measured in An Autumn Day (its fifteen shafts of light)',
    'bg_land_2a': 'measured in Rainbow Run',
    'bg_land_2b': 'measured in Rainbow Run',
    'bg_land_2c': 'measured in Rainbow Run',
    'flower_stem_1': 'measured in Rainbow Run',
    'flower_stem_2': 'measured in Rainbow Run',
    'flower_stem_3': 'measured in Rainbow Run',
    'flower_8': 'measured in Rainbow Run',
    'arbito_flower_3': 'measured in Rainbow Run',
    'arbito_bush2': 'measured in Rainbow Run',
    'arbito_bush3': 'measured in Rainbow Run',
    'arbito_bush5': 'measured in Rainbow Run',
    'arbito_bush7': 'measured in Rainbow Run',
    'bush13': 'measured in Rainbow Run',
    'puddle_3d': 'measured in Rainbow Run',
    'tree_foliage_red_small': "measured in An Autumn Day (the far trees' leaves)",
    'tree_foliage_red_small2': "measured in An Autumn Day (the far trees' leaves)",
    'tree_house_01': 'measured in The Society of Keen-Eyed Noticers (the huts and the clubhouse)',
    'tree_house_02': 'measured in The Society of Keen-Eyed Noticers (the huts and the clubhouse)',
    'bridge_bright': 'measured in The Society of Keen-Eyed Noticers (its rope bridges)',
    'quest_sign_back_01a_treehousequest1': "measured in The Society of Keen-Eyed Noticers (the club's signs)",
    'quest_sign_exit_01a_treehousequest1': "measured in The Society of Keen-Eyed Noticers (the club's signs)",
    'quest_sign_nail_01a_treehousequest1': "measured in The Society of Keen-Eyed Noticers (the club's signs)",
    'quest_sign_nail_01b_treehousequest1': "measured in The Society of Keen-Eyed Noticers (the club's signs)",
    'quest_symbol_normal_cosma_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_friendly_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_humbaba_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_lem_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_mab_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_pot_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_spriggan_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_normal_tii_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_cosma_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_friendly_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_humbaba_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_lem_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_mab_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_pot_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_spriggan_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_glow_tii_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_cosma_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_friendly_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_humbaba_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_lem_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_mab_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_pot_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_spriggan_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'quest_symbol_red_tii_01a_treehousequest1': 'measured in The Society of Keen-Eyed Noticers (the eight sketches)',
    'k04_babyrings_01': "measured in The Kid's Room",
    'k04_bed_01': "measured in The Kid's Room",
    'k04_blocko_01': "measured in The Kid's Room",
    'k04_blocko_02': "measured in The Kid's Room",
    'k04_blocko_03': "measured in The Kid's Room",
    'k04_blocko_04': "measured in The Kid's Room",
    'k04_carpet_01_white': "measured in The Kid's Room",
    'k04_craylon_01': "measured in The Kid's Room",
    'k04_craylon_02': "measured in The Kid's Room",
    'k04_craylon_03': "measured in The Kid's Room",
    'k04_doll_01_panda': "measured in The Kid's Room",
    'k04_door_01': "measured in The Kid's Room",
    'k04_dresser_03': "measured in The Kid's Room",
    'k04_molding_01': "measured in The Kid's Room",
    'k04_pandasketch_01': "measured in The Kid's Room",
    'k04_sock_01': "measured in The Kid's Room",
    'k04_stool_01': "measured in The Kid's Room",
    'k04_table_07': "measured in The Kid's Room",
    'k04_table_08': "measured in The Kid's Room",
    'k04_tallguything_01': "measured in The Kid's Room",
    'k04_teacup_01': "measured in The Kid's Room",
    'k04_teapot_01': "measured in The Kid's Room",
    'k04_teddybear_01': "measured in The Kid's Room",
    'k04_wallcrack_02': "measured in The Kid's Room",
    'k04_wallpaper_08_monsters': "measured in The Kid's Room",
    'k04_xylophone_01': "measured in The Kid's Room",
    'blur_purple_flower_1_maytang': 'measured in Pintura Prosa',
    'blur_purple_flower_bunch_maytang': 'measured in Pintura Prosa',
    'dead_tree_harp_maytang': 'measured in Pintura Prosa',
    'evenground_patch_3_maytang': 'measured in Pintura Prosa',
    'light_front_single_1_maytang': 'measured in Pintura Prosa',
    'tree_coniferous_04_maytang': 'measured in Pintura Prosa',
    'tree_coniferous_08_maytang': 'measured in Pintura Prosa',
    'tree_coniferous_12_maytang': 'measured in Pintura Prosa',
    'tree_group_bg_1_maytang': 'measured in Pintura Prosa',
    'waterlilies_leaves_1_maytang': 'measured in Pintura Prosa',
    'waterlilies_leaves_2_maytang': 'measured in Pintura Prosa',
    'waterlilies_leaves_3_maytang': 'measured in Pintura Prosa',
    'door_asset_bottletree_interior': 'measured in Room 15, Jethimadh Tower (the wooden door of its way out, I826)',
    'window_cutout': "measured in tile (B.T.C Room #3: the three wall screens' frames and glass)",
    'doorway2': 'measured in tile (B.T.C Room #3: the EXIT door, with its light)',
    'arbito_finishline_bar_close': 'measured in light (Walk Toward the Light: the five red striped poles)',
    'waterfall_lightwave_esquibeth_01': 'measured in Western Grotto (the golden falls, x ~840 from the top to ~560; stood in by a tinted haze oval until shipped)',
    'patch': "measured in Operation: Grow (the four stalks' planting patches)",
    'door_asset_bottletree_interior_side': 'measured in Operation: Grow (the narrow door by the EXIT)',
    'treehouselight_round_on_limbo1': 'measured in light (Walk Toward the Light)',
    'treehouselight_lantern_on_limbo1': 'measured in light',
    'treehouselight_lantern_off_limbo1': 'measured in light',
    'pillar': 'measured in tile (B.T.C Room #3)',
    'square_equilateral_01a_arbito_Transparency': 'measured in Mental Block (the panes of its boards)',
    'ladder_striped_base_01a_newxpblack': 'measured in Mental Block, Mental Block 2',
    'ladder_striped_tile_01a_newxpblack': 'measured in Mental Block, Mental Block 2',
    'statue_head_2': 'measured in Time Warp',
    'bush15': 'measured in Time Warp',
    'hole_2': 'measured in Time Warp',
    'puddle_3': 'measured in Time Warp',
    'puddle_3b': 'measured in Time Warp',
    'puddle_3c': 'measured in Time Warp',
    'groddle_up_arrows': 'measured in The Amazing Race (17 of them; ANIMATED in the original, arrows fade in one after another: wants the strip in js/deco-anim-list.js too, tools/deco-pipeline/animate.py SCENE_ANIMATED)',
    'arbito_platform_3': 'measured in Space Race',
    'platform_3b': 'measured in Space Race',
    'step_3a': 'measured in Space Race',
    'object_3': 'measured in Space Race',
    'object_3b': 'measured in Space Race',
    'object_3c': 'measured in Space Race',
    'ramp_1': 'measured in Star Sprint',
    'ramp_2': 'measured in Star Sprint',
    'planet_1_back': 'measured in Star Sprint',
    'planet_1_front': 'measured in Star Sprint',
    'step1_four': 'measured in Star Sprint',
    'step1_two': 'measured in Star Sprint',
    'step1_single': 'measured in Star Sprint',
    'pillar_4': 'measured in Star Sprint',
    'pillar_small_3a': 'measured in Star Sprint',
    'arbito_arrow_2': 'measured in Star Sprint, Crystal Climb',
    'arbito_hill_3': 'measured in Star Sprint',
    'hill_3b': 'measured in Star Sprint',
    'hill_small_1b': 'measured in Star Sprint',
    'hill_small_1': 'measured in Star Sprint',
    'hill_small_2b': 'measured in Star Sprint',
    'hill_small_2': 'measured in Star Sprint',
    'hill_small_3b': 'measured in Star Sprint',
    'hill_small_3': 'measured in Star Sprint',
    'sky_black_2000x1000': 'measured in Star Sprint',
    'sky_black_2000x500': 'measured in Star Sprint',
    'bg_land_1b': 'measured in Star Sprint',
    'patch_grass_1': 'measured in Star Sprint',
    'arbito_platform_1': 'measured in Crystal Climb',
    'arbito_platform_2': 'measured in Crystal Climb',
    'platform_2b': 'measured in Crystal Climb',
    'block_2': 'measured in Crystal Climb',
    'block_3': 'measured in Crystal Climb',
    'step_1a': 'measured in Crystal Climb',
    'step_2a': 'measured in Crystal Climb',
    'object_4': 'measured in Crystal Climb',
    'object_4b': 'measured in Crystal Climb',
    'fabric_cloud_1': 'measured in Picto Pattern',
    'platform_with_xsection_1': 'measured in Picto Pattern',
})


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def read_json(path, default):
    return json.load(open(path)) if os.path.exists(path) else default


def made_decos():
    """Our own shipped decos (gz_ names in public/assets/decos/groddle/: made art with its provenance in
    tools/provenance/made-decos.json, js/deco-new-list.js). They are drawn, so never missing."""
    d = os.path.join(os.path.dirname(MANIFEST), 'groddle')
    if not os.path.isdir(d):
        return set()
    return {f[:-5] for f in os.listdir(d) if f.startswith('gz_') and f.endswith('.webp') and '@' not in f}


def missing_now(place, manifest, twins):
    """Placed sprites the renderer cannot draw (not shipped, no shipped twin, not our own made deco)."""
    have = set(manifest) | made_decos()
    return sorted(n for n in place if n not in have and twins.get(n) not in have)


def made_stand_ins(place, manifest, twins):
    """{lost class: made deco} for placed classes with no Tiny Speck art that a made deco stands in for
    (street-render.js DECO_TWINS to a gz_ file; tools/provenance/made-decos.json `standsFor`). The game
    draws them, so they are not missing, but the level builder's library still has no art for them:
    a fork leaves them out with the missing ones (js/builder/zone.js forkStreet)."""
    have, made = set(manifest), made_decos()
    return {n: twins[n] for n in sorted(place) if n not in have and twins.get(n) in made}


def sources(n, place, index, cands):
    """[(label, kind)] for n: placing bundles first (most placements first), other bundles, source/."""
    used = [b for b in (place.get(n) or {}).get('bundles', {}) if b != 'None']
    rest = sorted(b for b, names in index.items() if n in names and b not in used)
    out = [(b, 'bundle') for b in used + rest]
    out += [(p, 'source') for p in cands.get(n, [])]
    return out


def swf_for(work, src, n, index):
    label, kind = src
    return audit.bundled_swf(work, label, n, index) if kind == 'bundle' else label


def cmd_list(args):
    place = audit.placements()
    index = audit.bundle_index()
    cands = audit.swf_candidates()
    miss = missing_now(place, json.load(open(MANIFEST)), sharp.deco_twins())
    rows = []
    for n in miss:
        srcs = sources(n, place, index, cands)
        p = place[n]
        rows.append({'name': n, 'placed': p['count'], 'streets': p['streets'], 'held': HELD.get(n),
                     'source': (srcs[0][1] + ':' + os.path.basename(srcs[0][0])) if srcs else None,
                     'example': p['example']})
    rows.sort(key=lambda r: (-r['streets'], -r['placed'], r['name']))
    have = [r for r in rows if r['source']]
    none = [r for r in rows if not r['source']]
    if args.json:
        json.dump({'missing': rows}, open(args.json, 'w'), indent=1)
    print(f'{len(rows)} placed decos missing: {len(have)} with a SWF, {len(none)} with none')
    for r in rows[: args.top]:
        print(f"  {r['name']:44s} {r['streets']:4d} streets {r['placed']:5d} placed  {r['source'] or '-'}")
    if none:
        print('no source:', ', '.join(r['name'] for r in none))
    return rows


def cmd_recover(args):
    work = args.work
    os.makedirs(work, exist_ok=True)
    place = audit.placements()
    index = audit.bundle_index()
    cands = audit.swf_candidates()
    manifest = json.load(open(MANIFEST))
    twins = sharp.deco_twins()
    miss = missing_now(place, manifest, twins)
    miss += [n for n in SCENE_DECOS if n not in manifest and n not in miss]
    if args.only:
        only = set(args.only.split(','))
        miss = [n for n in miss if n in only]
    miss = [n for n in miss if n not in HELD]
    rec = read_json(RECOVERED, {'about': 'G431: decos recovered by tools/deco-pipeline/recover.py', 'decos': {}})
    todo = []
    for n in CUTS:
        if n in manifest or (args.only and n not in set(args.only.split(','))):
            continue
        src, swf = cut_swf(work, n, index)
        root, longest = audit.swf_frames(swf)
        info = audit.swfinfo.read(swf)
        todo.append((n, swf, {
            'swf': audit.swf_label(src, work), 'swf_sha': sha(src)[:16], 'stage': info['stage'],
            'root_frames': root, 'sprite_frames': longest, 'frame': 1, 'variants_differ': [],
            'placed': 0, 'streets': 0, 'cut': CUTS[n]['cut'],
        }))
    for n in miss:
        srcs = sources(n, place, index, cands)
        if not srcs:
            continue
        chosen = srcs[0]
        swf = swf_for(work, chosen, n, index)
        others = []
        mine = sha(swf)
        for s in srcs[1:]:
            o = swf_for(work, s, n, index)
            if sha(o) != mine:
                others.append(os.path.basename(s[0]))
        root, longest = audit.swf_frames(swf)
        info = audit.swfinfo.read(swf)
        todo.append((n, swf, {
            'swf': audit.swf_label(swf, work), 'swf_sha': mine[:16], 'stage': info['stage'],
            'root_frames': root, 'sprite_frames': longest, 'frame': 1,
            'variants_differ': others, 'placed': (place.get(n) or {}).get('count', 0),
            'streets': (place.get(n) or {}).get('streets', 0),
            **({'scene': SCENE_DECOS[n]} if n in SCENE_DECOS else {}),
        }))
    print(f'{len(todo)} decos to recover', flush=True)
    done = []
    for i in range(0, len(todo), args.batch):
        chunk = todo[i:i + args.batch]
        while os.getloadavg()[0] > args.max_load:
            print(f'  load {os.getloadavg()[0]:.0f}: waiting', flush=True)
            time.sleep(30)
        t0 = time.time()
        found, src, out = audit.export_frames(work, 'recover', [(n, swf) for n, swf, _ in chunk], ZOOM)
        for n, swf, row in chunk:
            if n not in found:
                print(f'  {n}: FFDec gave no frame', flush=True)
                continue
            dest = os.path.join(SRC, n + '.png')
            shutil.copyfile(found[n], dest)
            row['png'] = build.png_size(dest)
            row['png_sha'] = sha(dest)[:16]
            rec['decos'][n] = row
            done.append(n)
        shutil.rmtree(src, ignore_errors=True)
        shutil.rmtree(out, ignore_errors=True)
        print(f'  {min(i + args.batch, len(todo))}/{len(todo)}  {time.time() - t0:.0f}s', flush=True)
    rec['decos'] = dict(sorted(rec['decos'].items()))
    json.dump(rec, open(RECOVERED, 'w'), indent=1)
    open(RECOVERED, 'a').write('\n')
    write_manifest(sorted(set(manifest) | set(done)))
    write_missing(place)
    print(f'recovered {len(done)}; names: {",".join(done)}')


def write_manifest(names):
    raw = open(MANIFEST).read()
    open(MANIFEST, 'w').write(json.dumps(names, indent=2) + ('\n' if raw.endswith('\n') else ''))


def write_missing(place=None):
    """missing-decos.json and _missing_now.txt from the streets as they are now."""
    place = place or audit.placements()
    manifest = json.load(open(MANIFEST))
    miss = missing_now(place, manifest, sharp.deco_twins())
    inv = read_json(MISSING_JSON, {})
    raw = open(MISSING_JSON).read() if os.path.exists(MISSING_JSON) else ''
    inv.update({'referenced': len(place), 'present': len(place) - len(miss), 'missingCount': len(miss), 'missing': miss,
                'madeStandIns': made_stand_ins(place, manifest, sharp.deco_twins())})
    open(MISSING_JSON, 'w').write(json.dumps(inv, indent=2) + ('\n' if raw.endswith('\n') or not raw else ''))
    open(MISSING_TXT, 'w').write('\n'.join(miss) + '\n')


def cmd_audit(args):
    """Score the recovered decos (tools/deco-audit audit --only) and merge their rows into report.json."""
    rec = read_json(RECOVERED, {'decos': {}})['decos']
    names = sorted(n for n in rec if os.path.exists(os.path.join(SRC, n + '.png')))
    if args.only:
        names = [n for n in names if n in set(args.only.split(','))]
    real = audit.REPORT
    tmp = os.path.join(args.work, 'report-recovered.json')
    audit.REPORT = tmp
    try:
        audit.cmd_audit(types.SimpleNamespace(work=os.path.join(args.work, 'audit'), only=','.join(names),
                                              batch=args.batch, zoom=2))
    finally:
        audit.REPORT = real
    new = {r['name']: r for r in json.load(open(tmp))['decos'] if r['name'] in set(names)}
    rep = json.load(open(real))
    rows = [r for r in rep['decos'] if r['name'] not in new]
    top = max((r.get('rank', 0) for r in rows), default=0)
    for i, n in enumerate(names):
        r = new[n]
        r['rank'] = top + 1 + i
        rows.append(r)
    rep['decos'] = rows
    rep['summary'] = dict(collections.Counter(r['status'] for r in rows))
    audit.dump_report(rep)
    bad = [n for n in names if new[n].get('status') != 'scored' or (new[n].get('badness') or 0) > 0.05]
    print(f'merged {len(names)} rows; summary {rep["summary"]}; not a clean score: {bad}')


def cmd_check(args):
    problems = []
    rec = read_json(RECOVERED, {'decos': {}})['decos']
    manifest = set(json.load(open(MANIFEST)))
    report = {r['name']: r for r in json.load(open(audit.REPORT))['decos']}
    for n, row in rec.items():
        png = os.path.join(SRC, n + '.png')
        if n not in manifest:
            problems.append(f'{n}: recovered but not in manifest.json')
        if not os.path.exists(png):
            problems.append(f'{n}: no source PNG')
        elif sha(png)[:16] != row.get('png_sha'):
            problems.append(f'{n}: source PNG differs from the recovered render')
        if n not in report:
            problems.append(f'{n}: not scored in tools/deco-audit/report.json')
        if not os.path.exists(os.path.join(build.OUT, n + '.webp')):
            problems.append(f'{n}: no {n}.webp (run build.py --only)')
    place = audit.placements()
    miss = missing_now(place, sorted(manifest), sharp.deco_twins())
    inv = read_json(MISSING_JSON, {})
    if inv.get('missing') != miss or inv.get('madeStandIns', {}) != made_stand_ins(place, sorted(manifest), sharp.deco_twins()):
        problems.append('missing-decos.json is stale (run --write-missing)')
    txt = [l for l in open(MISSING_TXT).read().split('\n') if l] if os.path.exists(MISSING_TXT) else []
    if txt != miss:
        problems.append('_missing_now.txt is stale (run --write-missing)')
    index = audit.bundle_index()
    cands = audit.swf_candidates()
    left = [n for n in miss if n not in HELD and sources(n, place, index, cands)]
    for n in SCENE_DECOS:
        if n not in rec:
            problems.append(f'{n}: a rebuilt room draws it but it is not recovered (run --only {n})')
    twins = sharp.deco_twins()
    for n, c in CUTS.items():
        if n not in rec:
            problems.append(f'{n}: a cut not recovered (run --only {n})')
        elif rec[n].get('swf_sha') != c['swf_sha'] or rec[n].get('cut') != c['cut']:
            problems.append(f'{n}: recovered.json row differs from CUTS (run --only {n})')
        if twins.get(c['from']) != n:
            problems.append(f"{n}: js/street-render.js DECO_TWINS should draw it for {c['from']}")
    for n in HELD:
        if n in manifest or n in rec:
            problems.append(f'{n}: held ({HELD[n]}) but shipped')
    if left:
        problems.append(f'{len(left)} missing decos still have a SWF: {", ".join(left[:12])}')
    for p in problems:
        print(p)
    held = [n for n in miss if n in HELD]
    print(f'{len(rec)} recovered, {len(miss)} still missing ({len(held)} held, {len(miss) - len(held)} with no SWF); {len(problems)} problems')
    return 1 if problems else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--json')
    ap.add_argument('--top', type=int, default=40)
    ap.add_argument('--work')
    ap.add_argument('--only')
    ap.add_argument('--batch', type=int, default=40)
    ap.add_argument('--max-load', type=float, default=40)
    ap.add_argument('--audit', action='store_true')
    ap.add_argument('--write-missing', action='store_true')
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    if args.check:
        sys.exit(cmd_check(args))
    if args.list:
        cmd_list(args)
        return
    if args.write_missing:
        write_missing()
        return
    if not args.work:
        ap.error('--work is required')
    if args.audit:
        cmd_audit(args)
    else:
        cmd_recover(args)


if __name__ == '__main__':
    main()
