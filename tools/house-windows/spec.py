"""Where the glass is in each house picture (build.py), in 1x art px from the picture's top-left corner.

`at`: points on a window's glass, each taking in the paint of its colour joined to it (`tol` a channel, inside
`clip` l, t, r, b). `inside`: an outline round a window, all of it but the warm brown of its frame.
`poly`: the outline itself, where the glass has too many shades to follow.
"""
import json, os
from PIL import Image

PUBLIC = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public'))

# A lot house's size as its street draws it (js/lot-houses.js), and a treehouse's (js/treehouse.js TREEHOUSE_STYLES).
DECO = {
    'door_asset_house_large_01': (415, 334),
    'door_asset_house_large_02': (415, 334),
    'door_asset_house_large_03': (393, 343),
    'door_asset_house_large_04': (415, 334),
    'door_asset_house_large_05': (415, 334),
    'door_asset_house_medium_01': (382, 293),
    'door_asset_house_medium_02': (383, 310),
    'door_asset_house_medium_03': (382, 293),
    'door_asset_house_medium_04': (371, 301),
    'door_asset_house_medium_05': (382, 293),
    'door_asset_house_small_01': (342, 285),
    'door_asset_house_small_02': (339, 251),
    'door_asset_house_small_03': (341, 234),
    'door_asset_house_small_04': (341, 234),
    'door_asset_house_small_05': (341, 234),
    'door_asset_alakol_1': (754, 392),
    'door_asset_alakol_2': (658, 370),
    'door_asset_alakol_3': (660, 347),
    'door_asset_alakol_4': (648, 406),
    'door_asset_alakol_5': (674, 343),
    'door_asset_treehouse_01': (314, 290),
    'door_asset_treehouse_02': (322, 381),
    'door_asset_treehouse_03': (314, 324),
    'door_asset_treehouse_04': (314, 291),
    'door_asset_treehouse_05': (314, 382),
    'door_asset_treehouse_06': (314, 340),
    'door_asset_treehouse_07': (429, 348),
    'door_asset_treehouse_08': (429, 342),
    'door_asset_treehouse_09': (428, 373),
}


def ell(cx, cy, rx, ry, cut=None):
    import math
    pts = [(round(cx + rx * math.cos(a * math.pi / 12), 1), round(cy + ry * math.sin(a * math.pi / 12), 1)) for a in range(24)]
    return [p for p in pts if cut is None or cut(p)]


def cottage_flowered(hid=False, **k):
    """A Cottage's two flowered windows (choices 2 to 7): the panes round the crossed boards, over the flowers.
    `hid`: the flowers are the glass's own colour, so the lower panes stop short of them."""
    low_l = [(43, 32), (58, 32), (57, 46), (45, 46), (43, 37), (30, 37), (30, 32)] if hid else [(30, 32), (58, 32), (57, 48), (30, 48)]
    low_r = [(180, 35), (208, 35), (208, 46), (192, 46), (187, 37), (180, 37)] if hid else [(180, 35), (208, 35), (208, 51), (180, 51)]
    return [
        {'inside': [(30, 4), (60, 4), (59, 27), (29, 27)], 'warm': k.get('warm', 16)},
        {'inside': low_l, 'warm': 16, **k},
        {'inside': [(178, 5), (211, 5), (211, 30), (178, 30)], 'warm': k.get('warm', 16)},
        {'inside': low_r, 'warm': 16, **k},
    ]


def frog(dy):
    """The frog's glass: the left eye (cut by the face), the right one, and a round window low on each side."""
    eye_l = [(40, 32), (42, 22), (48, 13), (57, 9), (67, 8), (76, 12), (82, 20), (83, 31), (76, 38), (68, 46), (62, 57), (45, 58), (41, 45)]
    eye_r = [(268, 30), (270, 19), (279, 11), (291, 8), (305, 9), (317, 15), (325, 27), (327, 42), (325, 55), (318, 65), (306, 69), (296, 64), (283, 50), (272, 40)]
    low_l = [(4, 226), (6, 213), (12, 205), (20, 202), (28, 203), (33, 215), (36, 228), (40, 240), (36, 246), (24, 248), (12, 243), (6, 236)]
    return [{'poly': [(x, y + dy) for x, y in p]} for p in (eye_l, eye_r, low_l, ell(351.5, 217, 23, 26))]


def gothic(tol):
    return [{'at': [p], 'tol': tol, 'close': 0} for p in ((16, 18), (30, 20), (24, 36), (14, 45), (33, 45), (24, 57))]


def rounds(*at):
    return [{'inside': ell(*e), 'warm': 44, 'dark': 75} for e in at]


def eyes(*at):
    return [{'at': [p], 'tol': 26} for p in at]


def glass(*seeds):
    return [{'at': s, 'tol': 26} for s in seeds]


def paper():
    """The paper windows of the two round-ended Orient roofs."""
    return [{'poly': [(186, 143), (185, 118), (190, 102), (202, 92), (216, 91), (230, 98), (238, 115), (240, 143)]},
            {'poly': [(426, 120), (427, 105), (432, 95), (439, 91), (439, 117)]}]


def sockets(*at):
    return [{'inside': ell(*e), 'dark': 104, 'warm': 60} for e in at]


def panes(*boxes):
    """A lot house's windows: the glass in each box (l, t, r, b), not its red-brown or cream boards."""
    return [{'inside': [(l, t), (r, t), (r, b), (l, b)], 'warm': 34, 'light': 205} for l, t, r, b in boxes]


def hole(x, y1, y2, rx=19, more=13):
    """A treehouse's window: the dark over and under its one board."""
    return [{'inside': ell(x, (y1 + y2) / 2, rx, (y2 - y1) / 2 + more), 'dark': 66, 'warm': 60}]


def oval(*at):
    return [{'inside': ell(*e), 'warm': 48} for e in at]


def arched(*boxes):
    out = []
    for l, t, r, b in boxes:
        w, h = r - l, b - t
        out.append({'inside': [(l, b), (l, t + h * 0.4), (l + w * 0.12, t + h * 0.18), (l + w * 0.32, t + h * 0.03), (l + w * 0.5, t),
                               (l + w * 0.7, t + h * 0.03), (l + w * 0.88, t + h * 0.18), (r, t + h * 0.4), (r, b)], 'warm': 50})
    return out


SPEC = {
    # Cottage
    'cottage_window_1': [{'poly': ell(27, 23, 10.5, 15.5)}, {'poly': ell(190, 25, 11, 14.5)}],
    'cottage_window_2': cottage_flowered(), 'cottage_window_3': cottage_flowered(light=200),
    'cottage_window_4': cottage_flowered(hid=True, warm=24), 'cottage_window_5': cottage_flowered(),
    'cottage_window_6': cottage_flowered(hid=True, warm=20), 'cottage_window_7': cottage_flowered(light=224),
    'cottage_window_8': [
        {'inside': [(14, 5), (46, 5), (46, 50), (14, 50)]}, {'inside': [(164, 5), (199, 5), (199, 52), (163, 52)]},
    ],
    'cottage_roof_8': [{'inside': [(275, 81), (278, 60), (284, 46), (292, 49), (294, 78)], 'warm': 14, 'dark': 80}],
    # Uralia (the frog): its two eyes and the two round windows below
    'frog_window_1': frog(0), 'frog_window_2': frog(20), 'frog_window_3': frog(0), 'frog_window_4': frog(13),
    # Creepy
    'creepy_window_1': gothic(14), 'creepy_window_2': gothic(8),
    'creepy_window_3': [{'at': [(25, 6)], 'tol': 14, 'clip': (14, 0, 44, 11), 'close': 0}],
    'creepy_window_4': [{'at': [(45, 55), (36, 60)], 'tol': 12}], 'creepy_window_5': [{'at': [(45, 55), (45, 40)], 'tol': 12, 'clip': (33, 38, 58, 72)}],
    **{f'creepy_window_{n}': [{'at': [(20, 22), (30, 40)], 'tol': 9}] for n in (6, 7, 8)},
    'creepy_roof_4': [{'at': [(95, 150)], 'tol': 10, 'clip': (78, 110, 130, 185)}], 'creepy_roof_5': [{'at': [(95, 150)], 'tol': 10, 'clip': (78, 110, 130, 185)}],
    # Firebog
    'firebog_windows_1': rounds((22.5, 59, 11.5, 14), (152, 25, 16.5, 19)), 'firebog_windows_4': {'like': 'firebog_windows_1'},
    'firebog_windows_2': [{'at': [(30, 68)], 'tol': 12}, {'at': [(145, 14)], 'tol': 12}],
    'firebog_windows_3': [{'inside': p, 'warm': 40, 'dark': 75} for p in (
        [(18, 52), (26, 66), (27, 78), (20, 87), (12, 84), (9, 74), (12, 62)],
        [(151, 12), (160, 24), (164, 40), (160, 53), (151, 59), (142, 54), (138, 41), (142, 24)])],
    'firebog_windows_5': [{'at': [(18, 73)], 'tol': 14}, {'at': [(150, 40)], 'tol': 14}],
    'firebog_top_1': rounds((79, 163, 13, 17)), 'firebog_top_5': {'like': 'firebog_top_1'}, 'firebog_top_2': rounds((48, 95.5, 12, 15)),
    'firebog_top_3': rounds((105, 119.5, 14, 18)), 'firebog_top_4': {'like': 'firebog_top_3'},
    # Hominid (the three glass eyes)
    'hominid_roof_1': eyes((167, 64), (58, 115), (290, 130)), 'hominid_roof_2': eyes((170, 64), (58, 115), (298, 130)),
    'hominid_roof_3': eyes((168, 61), (55, 113), (299, 127)), 'hominid_roof_4': eyes((115, 144), (327, 175)),
    'hominid_roof_5': eyes((111, 142), (329, 176)), 'hominid_roof_6': eyes((113, 142), (329, 176)),
    'hominid_roof_7': eyes((111, 143), (330, 176)),
    # Whimsy
    **{f'whimsy_windows_{n}': [{'at': [p], 'tol': 26, 'clip': c} for p, c in (
        ((89, 20), (74, 5, 104, 36)), ((198, 32), (189, 22, 208, 39)), ((185.5, 38), (182, 26, 188, 74)),
        ((219, 176), (210, 140, 232, 206)), ((254, 44), (248, 20, 262, 68)))] for n in (1, 2)},
    'whimsy_windows_4': glass([(106, 20)], [(208, 46)], [(274, 45)], [(53, 206)], [(237, 173)]), 'whimsy_windows_3': {'like': 'whimsy_windows_4'},
    **{f'whimsy_windows_{n}': glass([(102, 21)], [(188, 38)], [(221, 44)], [(192, 51)], [(215, 53)], [(263, 56)], [(35, 210)],
                                    [(63, 204)], [(35, 221)], [(63, 215)], [(230, 175)]) for n in (5, 6)},
    'whimsy_side_2': glass([(69, 94), (69, 111)]), 'whimsy_side_1': {'like': 'whimsy_side_2'}, 'whimsy_side_9': {'like': 'whimsy_side_2'},
    'whimsy_side_3': glass([(85, 138)]), 'whimsy_side_5': {'like': 'whimsy_side_3'}, 'whimsy_side_6': glass([(70, 112), (70, 126)]),
    'whimsy_side_7': glass([(82, 138)]),
    'whimsy_top_5': glass([(69, 154)], [(107, 200), (107, 225)]), 'whimsy_top_1': {'like': 'whimsy_top_5'}, 'whimsy_top_2': {'like': 'whimsy_top_5'},
    'whimsy_top_3': glass([(75, 135)]), 'whimsy_top_6': glass([(75, 135)]),
    'whimsy_top_7': glass([(93, 175), (95, 195)], [(65, 248)]),
    'whimsy_top_4': {'like': 'whimsy_top_7'}, 'whimsy_top_11': {'like': 'whimsy_top_7'},
    'whimsy_top_8': glass([(89, 151)], [(129, 195), (130, 220)]), 'whimsy_top_9': glass([(65, 122)]),
    'whimsy_top_10': glass([(98, 172), (100, 195)], [(68, 243)]),
    # Orient
    'orient_baseboard_1': [{'inside': [(322, 180), (322, 116), (346, 96), (346, 166)], 'dark': 60, 'close': 0}],
    'orient_roof_3': [{'inside': [(170, 77), (302, 83), (302, 100), (170, 98)], 'grey': 22}],
    'orient_roof_8': paper(), 'orient_roof_9': paper(),
    # Shipwreck, Bone
    'shipwreck_door_1': [{'poly': ell(70, 70.5, 14, 17)}],
    'bone_skull_1': sockets((127, 97, 32, 38), (207, 104, 40, 41)), 'bone_skull_2': sockets((51, 90, 32, 43), (176, 94, 42, 44)),
    'bone_skull_3': sockets((86, 48, 24, 34), (224, 52, 29, 34), (68, 129, 24, 28), (143, 130, 25, 30)),
    'bone_skull_4': sockets((43, 93, 34, 46), (166, 101, 41, 46)),
    # Quarter lot houses
    'door_asset_house_large_01': panes((176, 62, 249, 119)) + arched((102, 189, 146, 279)), 'door_asset_house_large_02': panes((99, 198, 130, 247)),
    'door_asset_house_large_03': panes((156, 72, 210, 140), (88, 188, 127, 278)),
    'door_asset_house_large_04': oval((200.5, 81.5, 29, 35), (120.5, 208, 21, 27), (204, 213, 16, 21)),
    'door_asset_house_large_05': panes((173, 69, 227, 134), (103, 183, 141, 276)), 'door_asset_house_medium_01': panes((82, 153, 121, 239)),
    'door_asset_house_medium_02': panes((163, 81, 202, 127), (87, 174, 127, 221)),
    'door_asset_house_medium_03': oval((187, 85, 22, 28), (117.5, 183, 19, 23), (191, 186, 16.5, 20)),
    'door_asset_house_medium_04': oval((178, 97, 15.5, 18.5)) + arched((87, 158, 127, 239)),
    'door_asset_house_medium_05': [{'inside': [(164, 113), (164, 77), (172, 62), (183, 54), (200, 54), (212, 62), (220, 77), (220, 113)], 'light': 130}],
    'door_asset_house_small_01': oval((100, 174, 16.5, 21), (170, 178, 15, 18.5)), 'door_asset_house_small_02': panes((84, 118, 119, 193)),
    'door_asset_house_small_03': arched((84, 103, 126, 181)), 'door_asset_house_small_04': panes((79, 116, 117, 162)),
    'door_asset_house_small_05': panes((87, 97, 121, 175)),
    'door_asset_alakol_1': panes((94, 123, 310, 206), (504, 245, 540, 366), (549, 245, 593, 366)),
    'door_asset_alakol_2': panes((298, 100, 512, 181), (157, 219, 195, 343), (207, 219, 249, 343)),
    'door_asset_alakol_3': panes((204, 80, 400, 161), (401, 199, 438, 323), (448, 199, 488, 323)),
    'door_asset_alakol_4': panes((100, 133, 318, 217), (169, 253, 207, 381), (218, 253, 263, 381)),
    'door_asset_alakol_5': panes((249, 65, 467, 157), (422, 193, 460, 319), (471, 193, 513, 319)),
    # Treehouses (the thatched one has no window)
    'door_asset_treehouse_01': hole(132, 56, 75), 'door_asset_treehouse_02': hole(142, 61, 79), 'door_asset_treehouse_04': hole(80, 177, 194, 19, 11),
    'door_asset_treehouse_05': hole(86, 285, 306), 'door_asset_treehouse_06': hole(197, 91, 124, 27, 17), 'door_asset_treehouse_07': hole(200, 65, 91),
    'door_asset_treehouse_08': hole(196, 69, 91, 25, 17), 'door_asset_treehouse_09': hole(205, 100, 118),
}
SIZES = {}
for _n in SPEC:
    SIZES[_n] = DECO.get(_n) or Image.open(os.path.join(PUBLIC, 'assets/sprites/home-house', _n + '.webp')).size
