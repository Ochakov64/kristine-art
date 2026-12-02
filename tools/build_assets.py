#!/usr/bin/env python3
"""Build every shop image from art/NN.jpg + products.json.

    python tools/build_assets.py

Needs: pillow numpy opencv-python-headless
Writes img/: pNN.jpg, pNN-sm.jpg, pNN-fig.webp, pNN-bg.jpg, pNN-sticker.webp, pNN-cut.webp,
stickers-K.jpg, stickers-K-flat.jpg, tattoos-sheet.jpg, tattoos-sheet-flat.jpg, tattoos-arms.jpg, tattoos-hand.jpg,
sun.webp + face.webp (hero logo), logo.webp (favicon)
"""
import json, math, os, random

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART, OUT = f"{ROOT}/art", f"{ROOT}/img"
DISPLAY = f"{ROOT}/tools/fonts/BagelFatOne-Regular.ttf"
BOLD = f"{ROOT}/tools/fonts/Poppins-Bold.ttf"

# palette sampled from the paintings (+ pink / navy accents)
PURPLE, DEEP, LIME, GREEN = (122, 45, 140), (11, 59, 52), (200, 236, 26), (63, 174, 69)
PINK, YELLOW, NAVY, LILAC = (255, 79, 163), (246, 239, 74), (20, 26, 69), (241, 228, 246)

random.seed(26)


def comp(base, layer, x, y):
    """alpha-composite layer onto base at (x, y), clipped to base bounds"""
    x, y = round(x), round(y)
    x0, y0 = max(x, 0), max(y, 0)
    x1, y1 = min(x + layer.width, base.width), min(y + layer.height, base.height)
    if x1 > x0 and y1 > y0:
        base.alpha_composite(layer.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))


def fit_h(im, h):
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


def color_mask(rgb, hue_min=125):
    """cut only the pink/purple canvas, keep every green piece. uint8 0..255"""
    hsv = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2HSV).astype(int)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    bg = cv2.medianBlur((((h >= hue_min) | (h <= 10)) & (s > 60) & (v > 35)).astype(np.uint8) * 255, 5) > 0
    # canvas = purple touching the edge, or a big patch; small purple specks inside clothing stay
    H, W = bg.shape
    n, lab, st, _ = cv2.connectedComponentsWithStats(bg.astype(np.uint8), connectivity=8)
    canvas = np.array([False] + [x == 0 or y == 0 or x + w == W or y + hh == H or a > 0.0005 * H * W
                                 for x, y, w, hh, a in st[1:]])
    fg = (~canvas[lab]).astype(np.uint8)
    fg = cv2.erode(fg, np.ones((3, 3), np.uint8))  # drop the 1px green/purple blend rim
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    green = ((h >= 15) & (h <= 105)).astype(np.float32)
    share = np.bincount(lab.ravel(), weights=green.ravel(), minlength=n) / np.maximum(st[:, cv2.CC_STAT_AREA], 1)
    # keep the figure + small green pieces (signatures, strands); drop navy dots etc. painted on the canvas
    keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 0.02 * H * W or (st[i, cv2.CC_STAT_AREA] >= 150 and share[i] > 0.5)]
    fg = np.isin(lab, keep).astype(np.float32)
    return (cv2.GaussianBlur(fg, (0, 0), 0.8) * 255).astype(np.uint8)


CUT_HUE = {"06": 112, "07": 112}  # navy/violet strokes and dots on these canvases count as background too


# signature corners (x0, y0, x1, y1 as fractions) left out of the cut-outs and stickers
ERASE = {"02": (0, 0, 0.52, 0.05), "10": (0, 0, 0.46, 0.05), "11": (0, 0, 0.47, 0.06)}


def figure_mask(rgb, pid=""):
    m = color_mask(rgb, CUT_HUE.get(pid, 125))
    if pid in ERASE:
        x0, y0, x1, y1 = ERASE[pid]
        h, w = m.shape
        m[round(y0 * h):round(y1 * h), round(x0 * w):round(x1 * w)] = 0
    return m


def with_alpha(rgb, mask):
    im = rgb.convert("RGBA")
    im.putalpha(Image.fromarray(mask))
    return im


def die_cut(cut, h, border):
    """figure (RGBA, cropped) -> sticker with white die-cut border. returns (sticker, border mask)"""
    fig = fit_h(cut, h)
    pad = border + 10
    W, H = fig.width + 2 * pad, fig.height + 2 * pad
    a = np.zeros((H, W), np.uint8)
    a[pad:pad + fig.height, pad:pad + fig.width] = np.array(fig.getchannel("A"))
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * border + 1,) * 2)
    b = cv2.dilate((a > 100).astype(np.uint8) * 255, k)
    b = ((cv2.GaussianBlur(b, (0, 0), border / 5) > 127) * 255).astype(np.uint8)  # rounder outline
    b = cv2.GaussianBlur(b, (0, 0), 0.8)
    out = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    out.putalpha(Image.fromarray(b))
    out.alpha_composite(fig, (pad, pad))
    return out, b


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    im = im.convert("RGBA")
    im.putalpha(Image.fromarray(np.minimum(np.array(im.getchannel("A")), np.array(m))))
    return im


def shadow_of(im, blur, opacity):
    a = np.array(im.getchannel("A")).astype(np.float32)
    a = cv2.GaussianBlur(a, (0, 0), blur) * opacity
    s = Image.new("RGBA", im.size, (8, 10, 30, 0))
    s.putalpha(Image.fromarray(a.clip(0, 255).astype(np.uint8)))
    return s


def gloss(im, strength=0.22, angle=-35, pos=0.35, width=0.18):
    """screen a soft diagonal highlight band onto an RGBA image (glossy finish)"""
    W, H = im.size
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = math.radians(angle)
    d = (xx * math.cos(t) + yy * math.sin(t)) / max(W, H)
    d -= d.min()
    g = np.exp(-(((d / d.max()) - pos) / width) ** 2) * strength
    g += np.exp(-(((d / d.max()) - pos - 0.22) / (width / 3)) ** 2) * strength * 0.5
    rgb = np.array(im.convert("RGB")).astype(np.float32) / 255
    rgb = 1 - (1 - rgb) * (1 - g[..., None])
    out = Image.fromarray((rgb * 255).astype(np.uint8)).convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out


def warp(im, angle, keystone, size):
    """rotate + slight perspective, onto a transparent canvas of `size`, centred"""
    W, H = im.size
    src = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
    k = keystone * W
    dst = np.float32([[k, 0], [W - k, 0], [W, H], [0, H]]) - [W / 2, H / 2]
    t = math.radians(angle)
    rot = np.float32([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
    dst = dst @ rot.T + [size[0] / 2, size[1] / 2]
    M = cv2.getPerspectiveTransform(src, dst.astype(np.float32))
    arr = cv2.warpPerspective(np.array(im), M, size, flags=cv2.INTER_LANCZOS4,
                              borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    return Image.fromarray(arr)


def surface(size, color, noise=6):
    """flat backdrop with a soft light spot and grain"""
    W, H = size
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    light = 1.12 - 0.28 * np.sqrt(((xx - W * 0.35) / W) ** 2 + ((yy - H * 0.3) / H) ** 2)
    arr = np.array(color, np.float32) * light[..., None]
    arr += np.random.default_rng(1).normal(0, noise, (H, W, 1))
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8)).convert("RGBA")


def text_img(text, font, fill, stroke=0, stroke_fill=None):
    bb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), text, font=font, stroke_width=stroke)
    im = Image.new("RGBA", (bb[2] - bb[0] + 4, bb[3] - bb[1] + 4), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((2 - bb[0], 2 - bb[1]), text, font=font, fill=fill,
                            stroke_width=stroke, stroke_fill=stroke_fill)
    return im


# ---------------------------------------------------------------- per painting
def build_painting(pid):
    rgb = Image.open(f"{ART}/{pid}.jpg").convert("RGB")
    fit_h(rgb, min(1500, rgb.height)).save(f"{OUT}/p{pid}.jpg", quality=84, optimize=True, progressive=True)
    sm = fit_h(rgb, 750)
    sm.save(f"{OUT}/p{pid}-sm.jpg", quality=82, optimize=True, progressive=True)

    mask = figure_mask(rgb, pid)
    m_sm = cv2.resize(mask, sm.size, interpolation=cv2.INTER_AREA)
    with_alpha(sm, m_sm).save(f"{OUT}/p{pid}-fig.webp", quality=86)
    hole = cv2.dilate((m_sm > 30).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    bg = cv2.inpaint(cv2.cvtColor(np.array(sm), cv2.COLOR_RGB2BGR), hole, 9, cv2.INPAINT_TELEA)
    cv2.imwrite(f"{OUT}/p{pid}-bg.jpg", bg, [cv2.IMWRITE_JPEG_QUALITY, 80])

    ys, xs = np.nonzero(mask > 20)
    cut = with_alpha(rgb, mask).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    sticker, _ = die_cut(cut, 640, 20)
    sticker.save(f"{OUT}/p{pid}-sticker.webp", quality=86)
    fit_h(cut, 360).save(f"{OUT}/p{pid}-cut.webp", quality=84)
    return cut


# ---------------------------------------------------------------- sticker sheet (A5 @ 300dpi)
def sticker_sheet(cuts, number):
    W, H, band, foot = 1748, 2480, 250, 215
    sheet = Image.new("RGBA", (W, H), LILAC + (255,))
    d = ImageDraw.Draw(sheet)
    dot = tuple(c - 14 for c in LILAC)
    for y in range(0, H, 24):
        for x in range((y // 24 % 2) * 12, W, 24):
            d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=dot)
    d.rectangle((0, 0, band, H), fill=LIME)
    d.rectangle((band, H - foot, W, H), fill=PINK)

    side = text_img("KRISTINE '26", ImageFont.truetype(DISPLAY, 300), PINK, 10, PURPLE).rotate(90, expand=True)
    side = fit_h(side, min(side.height, H - 160))
    comp(sheet, side, (band - side.width) / 2, (H - side.height) / 2)
    foot_txt = text_img(f"STICKER SHEET 0{number}  ·  BY KRISTINE STEFANIJA", ImageFont.truetype(DISPLAY, 82), YELLOW, 5, PURPLE)
    if foot_txt.width > W - band - 80:
        foot_txt = foot_txt.resize((W - band - 80, round(foot_txt.height * (W - band - 80) / foot_txt.width)), Image.LANCZOS)
    comp(sheet, foot_txt, band + (W - band - foot_txt.width) / 2, H - foot + (foot - foot_txt.height) / 2)

    cells = [(0, 0), (1, 0), (0, 1), (1, 1)]
    cw, ch = (W - band - 90) / 2, (H - foot - 90) / 2
    cut_line = tuple(c - 40 for c in LILAC)
    for cut, (cx, cy) in zip(cuts, cells):
        h = round(min(ch * 0.8, cw * 0.86 * cut.height / cut.width))
        st, b = die_cut(cut, h, 30)
        ring = cv2.dilate(b, np.ones((7, 7), np.uint8))
        line = Image.new("RGBA", st.size, cut_line + (0,))
        line.putalpha(Image.fromarray(ring))
        st = Image.alpha_composite(line, st)
        st = st.rotate(random.uniform(-7, 7), resample=Image.BICUBIC, expand=True)
        x = band + 45 + cx * cw + (cw - st.width) / 2 + random.uniform(-20, 20)
        y = 45 + cy * ch + (ch - st.height) / 2 + random.uniform(-20, 20)
        comp(sheet, shadow_of(st, 8, 0.18), x + 2, y + 8)
        comp(sheet, st, x, y)
    return rounded(sheet, 56)


def sheet_mockup(sheet, bg, angle, out):
    size = (1280, 1600)
    k = min(1300 / sheet.height, 1100 / sheet.width)  # tall A5 sticker sheets fill the height, the wide tattoo sheet the width
    s = sheet.resize((round(sheet.width * k), round(sheet.height * k)), Image.LANCZOS)
    s = warp(gloss(s), angle, 0.025, size)
    canvas = surface(size, bg)
    canvas.alpha_composite(shadow_of(s, 22, 0.7), (24, 34))
    canvas.alpha_composite(s)
    canvas.convert("RGB").save(out, quality=86, optimize=True, progressive=True)


def sheet_flat(sheet, bg, out):
    canvas = surface((1280, 1600), bg, noise=3)
    s = fit_h(sheet, 1480)
    comp(canvas, shadow_of(s, 14, 0.35), (1280 - s.width) / 2 + 6, 66)
    comp(canvas, s, (1280 - s.width) / 2, 60)
    canvas.convert("RGB").save(out, quality=88, optimize=True, progressive=True)


# ---------------------------------------------------------------- temporary tattoos: whole paintings, not cut-outs
TATTOO_ORDER = ["11", "09", "01", "05", "04", "03", "10", "06", "12", "08", "07", "02"]  # Kristine's sheet layout

# where the paintings sit on her arms in art/arms.jpg: (painting id, centre x, centre y, height px, rotation deg).
# Each painting once, each one wholly on a single surface (upper arm, shoulder, forearm), clear of the hands,
# the other arm, the straps and the leopard print, so nothing wraps onto another body part.
ARM_TATTOOS = [
    ("01", 272, 955, 120, -12),   # her right upper arm, left of the strap
    ("05", 935, 965, 140, 8),     # left shoulder
    ("09", 1010, 1150, 130, 10),  # left upper arm, above the elbow
    ("06", 440, 1230, 130, -10),  # right forearm, below the hand with the pen
    ("10", 830, 1395, 150, 6),    # left forearm across the bottom
    ("02", 1045, 1425, 150, -5),  # left forearm by the elbow
    ("04", 92, 1488, 112, 8),     # forearm under the ringed fingers
]


def even_light(im):
    """Same brightness, contrast and colour strength for every photo. The target (Lab lightness mean 113.5,
    spread 47.9, chroma 50.6) is measured from the softly lit photo of painting 10 Kristine picked as the look."""
    lab = cv2.cvtColor(np.array(im.convert("RGB")), cv2.COLOR_RGB2LAB).astype(np.float32)
    l, ab = lab[..., 0], lab[..., 1:] - 128
    l = (l - l.mean()) / l.std() * 47.9 + 113.5
    ab *= 50.6 / np.hypot(ab[..., 0], ab[..., 1]).mean()
    return Image.fromarray(cv2.cvtColor(np.dstack([l, ab + 128]).clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB))


def tattoo_sheet(lit):
    """Kristine's own sheet design (art/tattoo-sheet.webp): the 12 tiles are redrawn from the evenly lit photos
    on an even grid; her title column (x >= 1700) stays exactly as she made it."""
    sheet = Image.open(f"{ART}/tattoo-sheet.webp").convert("RGB")
    ImageDraw.Draw(sheet).rectangle((0, 0, 1690, sheet.height), fill=(118, 203, 45))  # her background green
    x0, y0, x1, y1, gap = 28, 32, 1677, 1869, 20
    w, h = (x1 - x0 - 3 * gap) / 4, (y1 - y0 - 2 * gap) / 3
    for i, pid in enumerate(TATTOO_ORDER):
        tile = ImageOps.fit(lit[pid], (round(w), round(h)), Image.LANCZOS)
        sheet.paste(tile, (round(x0 + i % 4 * (w + gap)), round(y0 + i // 4 * (h + gap))))
    return sheet


def tattoo_on_skin(photo, lit, places, out, ink=(0.6, 0.8)):
    """paintings printed on skin, looking like Kristine's old flash tattoos: the print is multiplied over the skin
    (takes on its tone, shading, pores and hair), a little see-through, softer colour, as soft as the photo.
    places: [(painting id, centre x, centre y, height px, rotation deg)] in photo pixels. Saved 4:5, centred.
    ink: (colour strength, opacity); the soft phone photo of her arms wants less than a sharp studio shot."""
    photo = np.array(Image.open(photo).convert("RGB"))
    skin = photo.astype(np.float32) / 255
    # ink only lands on skin: not on the tank top strap, the cable or the background
    smask = cv2.inRange(cv2.cvtColor(photo, cv2.COLOR_RGB2YCrCb), (60, 133, 77), (255, 180, 127))
    smask = cv2.morphologyEx(smask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    smask = cv2.GaussianBlur(smask.astype(np.float32) / 255, (0, 0), 1.0)
    tone = np.median(skin[smask > 0.5], axis=0)  # typical skin colour
    lum = skin @ np.float32([0.3, 0.59, 0.11])
    sheen = np.clip((lum - cv2.GaussianBlur(lum, (0, 0), 18)) * 3, 0, 1) * 0.08  # faint film shine

    H, W = lum.shape
    res = skin.copy()
    for pid, cx, cy, h, rot in places:
        im = Image.blend(lit[pid].convert("L").convert("RGB"), lit[pid], ink[0])
        t = rounded(fit_h(im, h), max(2, h // 16)).rotate(rot, resample=Image.BICUBIC, expand=True)
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        comp(layer, t, cx - t.width / 2, cy - t.height / 2)
        lay = np.array(layer).astype(np.float32) / 255
        col = cv2.GaussianBlur(lay[..., :3], (0, 0), 1.0)
        assert (smask[lay[..., 3] > 0.5] > 0.5).mean() > 0.99, f"tattoo {pid} at {cx},{cy} runs off the skin"
        a = (cv2.GaussianBlur(lay[..., 3], (0, 0), 1.0) * smask * ink[1])[..., None]
        res = res * (1 - a) + np.clip(col * skin / tone + sheen[..., None], 0, 1) * a
    res = Image.fromarray((res * 255).clip(0, 255).astype(np.uint8))
    top = (H - W * 5 // 4) // 2
    res = res.crop((0, top, W, top + W * 5 // 4))
    res.resize((1280, 1600), Image.LANCZOS).save(out, quality=86, optimize=True, progressive=True)


# ---------------------------------------------------------------- logo
def logo():
    """Hero logo from art/sun.webp + art/photo.webp (same 2000 px canvas, transparent).
    The sun spins behind the still photo, so both are cropped to one square centred on the photo."""
    sun = Image.open(f"{ART}/sun.webp").convert("RGBA")
    face = Image.open(f"{ART}/photo.webp").convert("RGBA")
    ys, xs = np.nonzero(np.array(face)[..., 3] > 128)
    cx, cy = round(xs.mean()), round(ys.mean())
    ys, xs = np.nonzero(np.array(sun)[..., 3] > 0)
    r = int(np.hypot(xs - cx, ys - cy).max()) + 4  # circle the rays sweep, so spinning never clips them
    box = (cx - r, cy - r, cx + r, cy + r)  # PIL pads outside the canvas with transparency
    sun, face = sun.crop(box), face.crop(box)
    sun.resize((1000, 1000), Image.LANCZOS).save(f"{OUT}/sun.webp", quality=88)
    face.resize((1000, 1000), Image.LANCZOS).save(f"{OUT}/face.webp", quality=90)
    Image.alpha_composite(sun, face).resize((192, 192), Image.LANCZOS).save(f"{OUT}/logo.webp", quality=90)


def main():
    os.makedirs(OUT, exist_ok=True)
    catalog = json.load(open(f"{ROOT}/products.json"))
    ids = [p["id"] for p in catalog["paintings"] if os.path.exists(f"{ART}/{p['id']}.jpg")]
    missing = [p["id"] for p in catalog["paintings"] if p["id"] not in ids]
    if missing:
        print("missing art/<id>.jpg for:", missing)
    cuts = {}
    for pid in ids:
        print("painting", pid)
        cuts[pid] = build_painting(pid)
    pool = list(cuts.values())

    def pick(pid, i):  # ponytail: preview fallback while some paintings are not uploaded yet
        return cuts.get(pid) or pool[i % len(pool)]

    sheet_bgs = [NAVY, (60, 22, 72), (8, 44, 40)]
    for n, sh in enumerate(catalog["stickerSheets"], 1):
        print("sticker sheet", n)
        sheet = sticker_sheet([pick(pid, n + i) for i, pid in enumerate(sh["paintings"])], n)
        sheet_mockup(sheet, sheet_bgs[(n - 1) % 3], [-8, 6, -4][(n - 1) % 3], f"{OUT}/stickers-{n}.jpg")
        sheet_flat(sheet, (250, 250, 244), f"{OUT}/stickers-{n}-flat.jpg")

    print("tattoos")
    lit = {pid: even_light(Image.open(f"{ART}/{pid}.jpg")) for pid in ids}
    sheet = tattoo_sheet(lit)
    sheet.save(f"{OUT}/tattoos-sheet-flat.jpg", quality=88, optimize=True, progressive=True)
    sheet_mockup(rounded(sheet, 30), (60, 22, 72), -5, f"{OUT}/tattoos-sheet.jpg")
    tattoo_on_skin(f"{ART}/arms.jpg", lit, ARM_TATTOOS, f"{OUT}/tattoos-arms.jpg")
    tattoo_on_skin(f"{ART}/hand.jpg", lit, [("01", 850, 1110, 400, -4), ("02", 690, 1800, 300, -14)],
                   f"{OUT}/tattoos-hand.jpg", ink=(0.8, 0.88))
    logo()
    print("done")


if __name__ == "__main__":
    main()
