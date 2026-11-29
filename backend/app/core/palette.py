"""
Pyxel 16-Color Palette Definition and Color Utilities.
Matches official Pyxel palette specifications exactly.
"""
from typing import Tuple, List, Dict

# Official Pyxel 16 Colors
# 0: Black, 1: Dark Blue, 2: Dark Purple, 3: Dark Green
# 4: Brown, 5: Dark Gray, 6: Light Gray, 7: White
# 8: Red, 9: Orange, 10: Yellow, 11: Green
# 12: Cyan, 13: Lavender, 14: Pink, 15: Peach
PYXEL_PALETTE: List[Dict[str, any]] = [
    {"index": 0,  "hex": "#000000", "rgb": (0, 0, 0),       "name": "Black"},
    {"index": 1,  "hex": "#1D2B53", "rgb": (29, 43, 83),    "name": "Dark Blue"},
    {"index": 2,  "hex": "#7E2553", "rgb": (126, 37, 83),   "name": "Dark Purple"},
    {"index": 3,  "hex": "#008751", "rgb": (0, 135, 81),    "name": "Dark Green"},
    {"index": 4,  "hex": "#AB5236", "rgb": (171, 82, 54),   "name": "Brown"},
    {"index": 5,  "hex": "#5F574F", "rgb": (95, 87, 79),    "name": "Dark Gray"},
    {"index": 6,  "hex": "#C2C3C7", "rgb": (194, 195, 199), "name": "Light Gray"},
    {"index": 7,  "hex": "#FFF1E8", "rgb": (255, 241, 232), "name": "White"},
    {"index": 8,  "hex": "#FF004D", "rgb": (255, 0, 77),     "name": "Red"},
    {"index": 9,  "hex": "#FFA300", "rgb": (255, 163, 0),   "name": "Orange"},
    {"index": 10, "hex": "#FFEC27", "rgb": (255, 236, 39),  "name": "Yellow"},
    {"index": 11, "hex": "#00E436", "rgb": (0, 228, 54),    "name": "Green"},
    {"index": 12, "hex": "#29ADFF", "rgb": (41, 173, 255),  "name": "Cyan"},
    {"index": 13, "hex": "#83769C", "rgb": (131, 118, 156), "name": "Lavender"},
    {"index": 14, "hex": "#FF77A8", "rgb": (255, 119, 168), "name": "Pink"},
    {"index": 15, "hex": "#FFCCAA", "rgb": (255, 204, 170), "name": "Peach"}
]

HEX_TO_INDEX: Dict[str, int] = {c["hex"].lower(): c["index"] for c in PYXEL_PALETTE}
INDEX_TO_RGB: Dict[int, Tuple[int, int, int]] = {c["index"]: c["rgb"] for c in PYXEL_PALETTE}
INDEX_TO_HEX: Dict[int, str] = {c["index"]: c["hex"] for c in PYXEL_PALETTE}

# Color palettes by theme
THEMES = {
    "default": [0, 7, 8, 9, 10, 11, 12, 14],
    "fire":    [0, 1, 2, 4, 8, 9, 10, 7],
    "water":   [0, 1, 5, 6, 7, 12, 13, 11],
    "forest":  [0, 1, 3, 4, 5, 10, 11, 7],
    "dark":    [0, 1, 2, 5, 6, 8, 13, 7],
    "gold":    [0, 4, 5, 9, 10, 15, 7, 6],
    "cyber":   [0, 1, 8, 10, 11, 12, 14, 7],
}

def get_rgb(color_index: int) -> Tuple[int, int, int]:
    return INDEX_TO_RGB.get(color_index % 16, (0, 0, 0))

def get_hex(color_index: int) -> str:
    return INDEX_TO_HEX.get(color_index % 16, "#000000")
