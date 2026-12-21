#!/usr/bin/env python3
"""Generate the in-trail Santa tracker art into public/assets/img/.

Run:  python3 scripts/make_tracker_art.py [name ...]
Needs OPENAI_API_KEY in the environment. Resume-safe: finished PNGs that already exist are
skipped, and the raw API output is cached in scripts/_tracker_raw/<name>.png. Passing names
forces those pieces to be regenerated from scratch (raw cache dropped too).

Pieces
  tracker-stowe-house.png   Stow House, the destination at the right end of the trail
  tracker-sleigh.png        Santa + one reindeer flying RIGHT, the moving marker

gpt-image-2.6-sunburst ignores background:"transparent", so both are drawn on flat #00FFFF
and keyed out in HSV with a hard alpha threshold + bbox crop. Final sizes are merged into
public/assets/img/board/manifest.json under their own keys (other entries untouched).

The house prompt is written from scripts/stowe-house-ref.png (the API takes no image input).
That photo is a close-up of the front: a pale sage grey-blue panelled door with a fan motif in
the top panel, warm red-brick piers either side set in pale rubble stone, a black wall lantern
with red and amber glass to the left, bare climbing vines over the stone above, matching
grey-blue window frames, round box hedges by the step, and a "STOW HOUSE" sign. Storeys and
roof are not visible in the photo, so those come from the brief (two storeys, low hipped roof).
"""
import base64, json, os, sys, time, urllib.request, urllib.error

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IMG = os.path.join(ROOT, 'public', 'assets', 'img')
MANIFEST = os.path.join(IMG, 'board', 'manifest.json')
RAW = os.path.join(ROOT, 'scripts', '_tracker_raw')
MODEL = 'gpt-image-2.6-sunburst'

STYLE = ("Warm children's storybook illustration, soft gouache texture, clean bold rounded shapes, "
         "a confident dark ink outline, palette: holly red #e63946, pine green #2a9d3f, "
         "tinsel gold #ffd166, snow cream #fbf3e4, night navy #0b1d3a. Friendly, cosy, cute. "
         "No text, no letters, no numbers, no sign, no watermark, no signature, no border, no frame. ")

CYAN = ("The ENTIRE background is one solid, perfectly flat, uniform bright cyan colour #00FFFF "
        "(pure RGB 0,255,255) from edge to edge: no sky, no shadow, no cast shadow, no glow, no gradient, "
        "no vignette, no texture, no ground plane beyond a small patch of snow under the subject, "
        "no other objects on the background. The subject itself contains no cyan or turquoise. ")

# name: (size, prompt, max_long_edge_px)
SPECS = {
    'tracker-stowe-house': ('1024x1024',
        "A cosy storybook picture of one old English village house, seen from the front and slightly "
        "from the front-left (three-quarter view), centred and filling most of the image. "
        "Two storeys. Walls of pale cream-grey rubble limestone, with warm orange-red brick edging "
        "around the front door and the window sides, like chunky brick quoins. A low hipped "
        "slate-grey roof with a soft rounded layer of snow on top and one small chimney. "
        "In the middle of the ground floor: a big front door painted soft sage grey (a muted "
        "grey-green), with raised square panels and a little fan-shaped sunburst carving in its top "
        "panel, a small black door knob, and a tiny green holly wreath with a red bow hung on it. "
        "On the wall just left of the door, a little old black lantern with red and amber stained "
        "glass, glowing warmly. Symmetrical small-paned sash windows with soft sage-grey frames, "
        "glowing warm yellow from inside: two windows upstairs and one either side of the door "
        "downstairs. A few bare twisty brown vines climbing over the front wall. Two round green "
        "box-hedge bushes either side of the front step, dusted with snow. "
        "Keep it chunky and very simple with big clear shapes, so it still reads as a house with "
        "a clear front door when shown only 46 pixels tall. " + CYAN + STYLE, 256),
    'tracker-sleigh': ('1536x1024',
        "Santa Claus flying through the air in his red wooden sleigh with curly gold runners and a "
        "brown sack of wrapped presents behind him, pulled by exactly ONE friendly reindeer with "
        "small antlers, a red harness with gold bells and a little red nose. Strict side profile, "
        "everything travelling to the RIGHT: the reindeer is out in front on the right side of the "
        "image, leaping forward with its legs stretched out, its head facing right; Santa sits in "
        "the sleigh behind it on the left, smiling and waving, his white beard and red hat with "
        "white fur trim clearly visible. A short gold rein links the reindeer to the sleigh. "
        "Wide horizontal composition, centred, a chunky simple icon-like silhouette that reads "
        "clearly at 70 pixels wide. " + CYAN + STYLE, 384),
}


def api_generate(name, size, prompt):
    raw = os.path.join(RAW, name + '.png')
    if os.path.exists(raw):
        print(f'raw  {name} (cached)', flush=True)
        return raw
    key = os.environ.get('OPENAI_API_KEY')
    if not key:
        sys.exit('OPENAI_API_KEY is not set')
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
    """Hard HSV key of cyan -> alpha 0, light despill on kept edges, crop to bbox."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32) / 255.0
    hsv = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32)
    h = hsv[..., 0] * (360.0 / 255.0)
    s = hsv[..., 1] / 255.0
    v = hsv[..., 2] / 255.0
    key = (h > 165) & (h < 200) & (s > 0.35) & (v > 0.45)
    alpha = np.where(key, 0, 255).astype(np.uint8)

    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    spill = (~key) & (g > r + 0.15) & (b > r + 0.15) & (np.abs(g - b) < 0.15)
    lim = np.maximum(r, np.minimum(g, b) * 0.6)
    g2 = np.where(spill, np.minimum(g, np.maximum(lim, g * 0.75)), g)
    b2 = np.where(spill, np.minimum(b, lim), b)
    out = np.dstack([r, g2, b2]) * 255.0
    res = Image.fromarray(np.dstack([out.clip(0, 255).astype(np.uint8), alpha]), 'RGBA')
    bbox = res.getchannel('A').getbbox()
    if not bbox:
        raise RuntimeError('chroma key removed everything')
    return res.crop(bbox)


def drop_specks(im, min_px=40):
    """Remove tiny stray opaque islands the key leaves behind (speckle in the cyan field)."""
    try:
        from scipy import ndimage
    except ImportError:
        return im
    a = np.asarray(im.getchannel('A')) > 0
    lab, n = ndimage.label(a)
    if n <= 1:
        return im
    sizes = ndimage.sum(a, lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= min_px])
    arr = np.asarray(im).copy()
    arr[..., 3] = np.where(keep, arr[..., 3], 0)
    out = Image.fromarray(arr, 'RGBA')
    return out.crop(out.getchannel('A').getbbox())


def fit(im, max_edge):
    w, h = im.size
    s = max_edge / max(w, h)
    if s < 1:
        im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    return im


def make_piece(name):
    size, prompt, max_edge = SPECS[name]
    raw = api_generate(name, size, prompt)
    if not raw:
        return False
    im = drop_specks(chroma_key(Image.open(raw)))
    im = fit(im, max_edge)
    im.putalpha(im.getchannel('A').point(lambda x: 255 if x >= 128 else 0))
    padded = Image.new('RGBA', (im.width + 4, im.height + 4), (0, 0, 0, 0))
    padded.paste(im, (2, 2))  # 2px clear margin: corners are always alpha 0
    padded.save(os.path.join(IMG, name + '.png'), optimize=True)
    return True


def update_manifest():
    with open(MANIFEST) as fh:
        man = json.load(fh)
    for name in SPECS:
        path = os.path.join(IMG, name + '.png')
        if not os.path.exists(path):
            continue
        im = Image.open(path)
        w, h = im.size
        a = np.asarray(im.getchannel('A'))
        man[name] = {
            'file': '../' + name + '.png',
            'width': w, 'height': h, 'aspect': round(w / h, 4), 'mode': im.mode,
            'cornerAlpha': [int(a[0, 0]), int(a[0, -1]), int(a[-1, 0]), int(a[-1, -1])],
            'opaqueFraction': round(float((a > 0).mean()), 3),
        }
    with open(MANIFEST, 'w') as fh:
        json.dump(man, fh, indent=2)
        fh.write('\n')
    return {k: man[k] for k in SPECS if k in man}


def main():
    os.makedirs(RAW, exist_ok=True)
    want = set(sys.argv[1:])
    bad = want - set(SPECS)
    if bad:
        sys.exit(f'unknown piece(s): {", ".join(sorted(bad))}')
    for name in SPECS:
        dest = os.path.join(IMG, name + '.png')
        if want and name not in want:
            continue
        if want:  # forced rebuild: drop cached raw + output
            for p in (dest, os.path.join(RAW, name + '.png')):
                if os.path.exists(p):
                    os.remove(p)
        elif os.path.exists(dest):
            print(f'skip {name} (exists)')
            continue
        ok = make_piece(name)
        print(('ok   ' if ok else 'FAIL ') + name, flush=True)
    print(json.dumps(update_manifest(), indent=1))


if __name__ == '__main__':
    main()
