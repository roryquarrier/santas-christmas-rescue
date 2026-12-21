#!/usr/bin/env python3
"""Generate the illustrated Snakes & Ladders board pieces into public/assets/img/board/.

Run:  python3 scripts/make_board_art.py [name ...]
Needs OPENAI_API_KEY in the environment. Resume-safe: the raw API output is cached as
board/_raw/<name>.png and every finished PNG that already exists is skipped. Pass names
(or delete the files) to rebuild specific pieces.

Pieces
  ladder-segment.png    tileable vertical candy-cane ladder section (chroma-keyed)
  snake-head.png        friendly snake head in a Santa hat, facing up (chroma-keyed)
  snake-tail.png        tapering snake tail, tip pointing down (chroma-keyed)
  snake-skin.png        seamless green/gold scale texture for the SVG <pattern>
  finish-sleigh.png     Santa's sleigh badge for square 100 (chroma-keyed)
  token-elf-round.png   256x256 circle cut from the existing ../token-elf.png
  token-bear-round.png  256x256 circle cut from the existing ../token-bear.png

gpt-image-2.6-sunburst ignores background:"transparent", so cut-out pieces are drawn
on flat #00FFFF and keyed out here in HSV with a hard alpha threshold + bbox crop.
"""
import base64, json, os, sys, time, urllib.request, urllib.error

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IMG = os.path.join(ROOT, 'public', 'assets', 'img')
OUT = os.path.join(IMG, 'board')
RAW = os.path.join(OUT, '_raw')
os.makedirs(RAW, exist_ok=True)
MODEL = 'gpt-image-2.6-sunburst'

STYLE = ("Warm children's storybook illustration, soft gouache texture, clean bold shapes, "
         "a confident dark ink outline, palette: holly red #e63946, pine green #2a9d3f, "
         "tinsel gold #ffd166, snow cream #fbf3e4, night navy #0b1d3a. Friendly, cute, never scary. "
         "No text, no letters, no numbers, no watermark, no signature, no border, no frame. ")

CYAN = ("The ENTIRE background is one solid, perfectly flat, uniform bright cyan colour #00FFFF "
        "(pure RGB 0,255,255) from edge to edge: no shadow, no cast shadow, no glow, no gradient, "
        "no vignette, no texture, no floor, no other objects on the background. The subject itself "
        "contains no cyan, turquoise or light-blue colours at all. ")

# name: (size, prompt, chroma_key, max_long_edge_px)
SPECS = {
    'ladder-segment': ('1024x1536',
        "A single straight section of a wooden toy ladder, perfectly vertical and seen exactly "
        "front-on, flat with no perspective. Two parallel side rails painted as red-and-white "
        "candy-cane stripes running straight from the very top edge of the image to the very "
        "bottom edge, cut off cleanly at both edges so the section can repeat seamlessly end to end. "
        "Exactly four evenly spaced warm golden wooden rungs between the rails, with a little "
        "sprig of holly tied on one rail. The ladder is narrow and fills the image height; the "
        "rails are thick enough to read at small size. " + CYAN + STYLE, True, 512),
    'snake-head': ('1024x1024',
        "Top-down view of the head of a friendly cartoon Christmas snake, the head pointing straight "
        "UP toward the top of the image and the short neck reaching straight down and cut off "
        "cleanly at the bottom edge of the image, centred. Pine-green scaly skin with gold tinsel "
        "speckles, big round shining cute eyes, rosy cheeks, a happy smile, a tiny red forked tongue, "
        "and a small floppy red Santa hat with white fur trim and a white pom-pom on its head. "
        "The neck at the bottom edge is a plain green tube about a third of the head's width. "
        + CYAN + STYLE, True, 512),
    'snake-tail': ('1024x1536',
        "Top-down view of the tail end of a friendly cartoon Christmas snake: a pine-green scaly "
        "tube that starts at full width cut off cleanly along the TOP edge of the image and tapers "
        "smoothly downward in a gentle curve to a thin pointed tip near the bottom, with a small "
        "red-and-gold jingle bell tied to the very tip with a red ribbon. Gold tinsel speckles on "
        "the green skin. Vertical, centred, filling the image height. " + CYAN + STYLE, True, 512),
    'snake-skin': ('1024x1024',
        "A seamless, perfectly tileable square texture of friendly cartoon snake scales filling "
        "the whole image edge to edge: rows of rounded overlapping scales in pine green #2a9d3f "
        "and a slightly darker green, each with a soft lighter highlight, and scattered tiny "
        "tinsel-gold #ffd166 sparkle dots. Even, flat lighting, no focal point, no shadows, "
        "no objects, nothing but the repeating scale pattern. " + STYLE, False, 256),
    'finish-sleigh': ('1024x1024',
        "Santa's red wooden sleigh with curly gold runners, piled high with wrapped presents in "
        "red, green and gold with ribbon bows, a sprig of holly on the front, seen from the side "
        "and centred, a chunky simple badge-like icon that reads clearly at 60 pixels. "
        + CYAN + STYLE, True, 384),
}

TOKENS = {'token-elf-round': 'token-elf.png', 'token-bear-round': 'token-bear.png'}
TOKEN_PX = 256


def api_generate(name, size, prompt):
    raw = os.path.join(RAW, name + '.png')
    if os.path.exists(raw):
        print(f'raw  {name} (cached)', flush=True)
        return raw
    key = os.environ['OPENAI_API_KEY']
    body = json.dumps({'model': MODEL, 'prompt': prompt, 'size': size, 'n': 1}).encode()
    req = urllib.request.Request('https://api.openai.com/v1/images/generations', data=body,
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    for attempt in range(3):
        t = time.time()
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                d = json.load(r)
            with open(raw, 'wb') as f:
                f.write(base64.b64decode(d['data'][0]['b64_json']))
            print(f'gen  {name} {size} {time.time()-t:.0f}s', flush=True)
            return raw
        except urllib.error.HTTPError as e:
            print(f'ERR  {name} HTTP {e.code} {e.read()[:300]!r}', flush=True)
            if e.code == 400:
                return None
        except Exception as e:  # network hiccup: retry
            print(f'ERR  {name} {type(e).__name__} {e}', flush=True)
        time.sleep(5 * (attempt + 1))
    return None


def chroma_key(im):
    """Hard HSV key of cyan -> alpha 0, then crop to the subject's bbox.
    No defringe/erosion pass: that eats the thin ladder rungs. A light despill pulls
    leftover cyan tint off kept edge pixels instead."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32) / 255.0
    hsv = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32)
    h = hsv[..., 0] * (360.0 / 255.0)
    s = hsv[..., 1] / 255.0
    v = hsv[..., 2] / 255.0
    key = (h > 165) & (h < 200) & (s > 0.35) & (v > 0.45)
    alpha = np.where(key, 0, 255).astype(np.uint8)

    # despill: on kept pixels where both G and B exceed R (cyan cast), clamp them toward max(R, ...)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    spill = (~key) & (g > r + 0.15) & (b > r + 0.15) & (np.abs(g - b) < 0.15)
    lim = np.maximum(r, np.minimum(g, b) * 0.6)
    g2 = np.where(spill, np.minimum(g, np.maximum(lim, g * 0.75)), g)
    b2 = np.where(spill, np.minimum(b, lim), b)
    out = np.dstack([r, g2, b2]) * 255.0
    rgba = np.dstack([out.clip(0, 255).astype(np.uint8), alpha])
    res = Image.fromarray(rgba, 'RGBA')
    bbox = res.getchannel('A').getbbox()
    if not bbox:
        raise RuntimeError('chroma key removed everything')
    return res.crop(bbox)


def fit(im, max_edge):
    w, h = im.size
    s = max_edge / max(w, h)
    if s < 1:
        im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    return im


def make_piece(name):
    size, prompt, keyed, max_edge = SPECS[name]
    raw = api_generate(name, size, prompt)
    if not raw:
        return False
    im = Image.open(raw)
    if keyed:
        im = chroma_key(im)
        # hard-threshold alpha again after resampling so edges stay clean
        im = fit(im, max_edge)
        a = im.getchannel('A').point(lambda x: 255 if x >= 128 else 0)
        im.putalpha(a)
        # 2px clear margin so corners are always alpha 0. The ladder keeps its rails flush
        # top/bottom (pad x only) so segments tile end to end with no gap.
        px, py = 2, (0 if name == 'ladder-segment' else 2)
        padded = Image.new('RGBA', (im.width + 2 * px, im.height + 2 * py), (0, 0, 0, 0))
        padded.paste(im, (px, py))
        im = padded
    else:
        im = fit(im.convert('RGB'), max_edge)
    im.save(os.path.join(OUT, name + '.png'), optimize=True)
    return True


def make_token(name, src):
    """Cut the round token out of the existing square art (never modifies the source)."""
    im = Image.open(os.path.join(IMG, src)).convert('RGB')
    arr = np.asarray(im).astype(np.int32)
    bg = arr[4, 4]
    mask = np.abs(arr - bg).sum(axis=2) > 30
    ys, xs = np.nonzero(mask)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    r = min(x1 - x0, y1 - y0) / 2 - 2  # stay just inside the white ring's outer edge
    crop = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r)))
    crop = crop.resize((TOKEN_PX, TOKEN_PX), Image.LANCZOS)
    ss = 4  # supersampled antialiased circle mask; corners stay exactly 0
    m = Image.new('L', (TOKEN_PX * ss, TOKEN_PX * ss), 0)
    ImageDraw.Draw(m).ellipse((ss, ss, TOKEN_PX * ss - ss - 1, TOKEN_PX * ss - ss - 1), fill=255)
    m = m.resize((TOKEN_PX, TOKEN_PX), Image.LANCZOS)
    out = crop.convert('RGBA')
    out.putalpha(m)
    out.save(os.path.join(OUT, name + '.png'), optimize=True)
    return True


def write_manifest():
    man = {}
    for f in sorted(os.listdir(OUT)):
        if not f.endswith('.png'):
            continue
        im = Image.open(os.path.join(OUT, f))
        w, h = im.size
        entry = {'file': f, 'width': w, 'height': h, 'aspect': round(w / h, 4), 'mode': im.mode}
        if im.mode == 'RGBA':
            a = np.asarray(im.getchannel('A'))
            entry['cornerAlpha'] = [int(a[0, 0]), int(a[0, -1]), int(a[-1, 0]), int(a[-1, -1])]
            entry['opaqueFraction'] = round(float((a > 0).mean()), 3)
        man[f[:-4]] = entry
    man['_model'] = MODEL
    with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
        json.dump(man, fh, indent=2)
    return man


def main():
    want = set(sys.argv[1:])
    for name in list(SPECS) + list(TOKENS):
        if want and name not in want:
            continue
        dest = os.path.join(OUT, name + '.png')
        if os.path.exists(dest) and not want:
            print(f'skip {name} (exists)')
            continue
        ok = make_token(name, TOKENS[name]) if name in TOKENS else make_piece(name)
        print(('ok   ' if ok else 'FAIL ') + name, flush=True)
    man = write_manifest()
    print(json.dumps(man, indent=1))


if __name__ == '__main__':
    main()
