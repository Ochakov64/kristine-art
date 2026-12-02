#!/usr/bin/env python3
"""Build every shop image from art/NN.jpg + products.json.

    python tools/build_assets.py

Needs: pillow numpy opencv-python-headless rembg  (u2net model downloads on first run).
Writes img/: pNN.jpg, pNN-sm.jpg, pNN-fig.webp, pNN-bg.jpg, pNN-sticker.webp, pNN-cut.webp,
stickers-K.jpg, stickers-K-flat.jpg, tattoos-hand.jpg, tattoos-sheet.jpg,
sun.webp + face.webp (hero logo), logo.webp (favicon)
"""
import json, math, os, random

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from rembg import new_session, remove

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART, OUT = f"{ROOT}/art", f"{ROOT}/img"
DISPLAY = f"{ROOT}/tools/fonts/BagelFatOne-Regular.ttf"
BOLD = f"{ROOT}/tools/fonts/Poppins-Bold.ttf"

# palette sampled from the paintings (+ pink / navy accents)
PURPLE, DEEP, LIME, GREEN = (122, 45, 140), (11, 59, 52), (200, 236, 26), (63, 174, 69)
PINK, YELLOW, NAVY, LILAC = (255, 79, 163), (246, 239, 74), (20, 26, 69), (241, 228, 246)

random.seed(26)
SESSION = new_session("u2net")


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


def figure_mask(rgb, pid=""):
    return color_mask(rgb, CUT_HUE.get(pid, 125))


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


# ---------------------------------------------------------------- photo fixes (source files stay untouched)
def brighten(rgb, gamma=0.72, chroma=1.25):
    """lift midtones + colour of a photo taken in low light"""
    lab = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2LAB).astype(np.float32)
    lab[..., 0] = 255 * (lab[..., 0] / 255) ** gamma
    lab[..., 1:] = 128 + (lab[..., 1:] - 128) * chroma
    return Image.fromarray(cv2.cvtColor(lab.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB))


def deglare(rgb, strength=0.85):
    """tone down light reflecting off glossy paint: bright colourless specks inside big dark areas (hair)"""
    a = np.array(rgb)
    hsv = cv2.cvtColor(a, cv2.COLOR_RGB2HSV).astype(np.float32)
    s, v = hsv[..., 1], hsv[..., 2]
    medv = cv2.medianBlur(v.astype(np.uint8), 31).astype(np.float32)
    n, lab, st, _ = cv2.connectedComponentsWithStats((medv < 80).astype(np.uint8), connectivity=8)
    big = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 0.02 * v.size])  # not the eyes
    w = np.clip((v - medv - 12) / 30, 0, 1) * np.clip((150 - s) / 60, 0, 1) * big * strength
    w = cv2.GaussianBlur(cv2.dilate(w, np.ones((3, 3), np.uint8)), (0, 0), 0.8)[..., None]
    return Image.fromarray((a * (1 - w) + cv2.medianBlur(a, 15) * w).astype(np.uint8))


FIXES = {"08": deglare, "12": brighten}  # 08: light glare on the hair · 12: photographed in low light


# ---------------------------------------------------------------- per painting
def build_painting(pid):
    rgb = Image.open(f"{ART}/{pid}.jpg").convert("RGB")
    if pid in FIXES:
        rgb = FIXES[pid](rgb)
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
    s = sheet.resize((round(1300 * sheet.width / sheet.height), 1300), Image.LANCZOS)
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


# ---------------------------------------------------------------- temporary tattoos
def tattoo_sheet(cuts, out):
    W, H, head = 920, 1320, 170
    paper = Image.new("RGBA", (W, H), (251, 251, 246, 255))
    d = ImageDraw.Draw(paper)
    for x in range(0, W, 40):
        d.line((x, head, x, H), fill=(236, 238, 242), width=2)
    for y in range(head, H, 40):
        d.line((0, y, W, y), fill=(236, 238, 242), width=2)
    d.rectangle((0, 0, W, head), fill=NAVY)
    t1 = text_img("TEMPORARY TATTOOS", ImageFont.truetype(DISPLAY, 78), LIME)
    t2 = text_img("PACK OF 12  ·  KRISTINE '26", ImageFont.truetype(BOLD, 34), PINK)
    comp(paper, t1, (W - t1.width) / 2, 26)
    comp(paper, t2, (W - t2.width) / 2, 30 + t1.height + 6)

    cols, rows, m = 3, 4, 30
    cw, ch = (W - 2 * m) / cols, (H - head - 2 * m) / rows
    for i in range(1, cols):
        x = m + i * cw
        for y in range(head + m, H - m, 22):
            d.line((x, y, x, y + 10), fill=(190, 190, 196), width=3)
    for j in range(1, rows):
        y = head + m + j * ch
        for x in range(m, W - m, 22):
            d.line((x, y, x + 10, y), fill=(190, 190, 196), width=3)
    for i, cut in enumerate(cuts[:12]):
        c, r = i % cols, i // cols
        im = cut
        s = min((cw - 40) / im.width, (ch - 40) / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        comp(paper, im, m + c * cw + (cw - im.width) / 2, head + m + r * ch + (ch - im.height) / 2)
    paper = gloss(rounded(paper, 26), strength=0.28, pos=0.45)

    size = (1280, 1600)
    p = warp(paper, 6, 0.0, size)
    canvas = surface(size, (226, 120, 190))
    canvas.alpha_composite(shadow_of(p, 20, 0.55), (22, 30))
    canvas.alpha_composite(p)
    canvas.convert("RGB").save(out, quality=86, optimize=True, progressive=True)


def tattoo_on_skin(photo, cuts, places, out):
    """places: [(cut index, centre x, centre y, height px, rotation deg)] in photo pixels"""
    hand = Image.open(photo).convert("RGB")
    skin = np.array(hand).astype(np.float32) / 255
    hmask = np.array(remove(hand, session=SESSION, only_mask=True)).astype(np.float32) / 255
    hmask = cv2.erode(hmask, np.ones((9, 9), np.uint8))
    lum = skin @ np.float32([0.3, 0.59, 0.11])
    texture = (lum / (cv2.GaussianBlur(lum, (0, 0), 4) + 1e-3)) ** 0.9  # pores, hair, creases
    shade = cv2.GaussianBlur(lum, (0, 0), 30)
    shade = shade / np.median(shade[hmask > 0.5])
    sheen = np.clip((lum - cv2.GaussianBlur(lum, (0, 0), 18)) * 3, 0, 1)

    out_img = skin.copy()
    for idx, cx, cy, h, rot in places:
        t = fit_h(cuts[idx % len(cuts)], h).rotate(rot, resample=Image.BICUBIC, expand=True)
        layer = Image.new("RGBA", hand.size, (0, 0, 0, 0))
        comp(layer, t, cx - t.width / 2, cy - t.height / 2)
        lay = np.array(layer).astype(np.float32) / 255
        col = cv2.GaussianBlur(lay[..., :3], (0, 0), 0.7)
        a = cv2.GaussianBlur(lay[..., 3], (0, 0), 1.0) * hmask * 0.93
        ink = col * (0.25 + 0.75 * np.clip(shade, 0.6, 1.3))[..., None] * texture[..., None]
        ink = ink * 0.88 + col * skin * 0.12  # a little skin tone bleeds through the print
        ink += (sheen * 0.22 + 0.03)[..., None]  # temporary-tattoo film shine
        a = a[..., None]
        out_img = out_img * (1 - a) + np.clip(ink, 0, 1) * a
    res = Image.fromarray((out_img * 255).clip(0, 255).astype(np.uint8))
    top = (res.height - res.width * 5 // 4) // 2 + 40
    res = res.crop((0, top, res.width, top + res.width * 5 // 4)).resize((1280, 1600), Image.LANCZOS)
    res.save(out, quality=86, optimize=True, progressive=True)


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
    tcuts = [pick(p["id"], i) for i, p in enumerate((catalog["paintings"] * 12)[:12])]
    tattoo_sheet(tcuts, f"{OUT}/tattoos-sheet.jpg")
    tattoo_on_skin(f"{ART}/hand.jpg", tcuts, [(0, 850, 1110, 400, -4), (1, 690, 1800, 300, -14)],
                   f"{OUT}/tattoos-hand.jpg")
    logo()
    print("done")


if __name__ == "__main__":
    main()
