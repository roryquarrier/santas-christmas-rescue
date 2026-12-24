#!/usr/bin/env python3
"""Generate ONE composite Elfie character sheet into assets-raw/elfie-sheet.png.

Run:  python3 scripts/make_elfie_sheet.py [--force]
Needs OPENAI_API_KEY in the environment. Resume-safe: if assets-raw/elfie-sheet.png already
exists it is skipped, and the raw API output is cached in scripts/_elfie_raw/elfie-sheet.png.
--force drops both and regenerates from scratch.

Unlike make_tracker_art.py this calls the images EDIT endpoint with THREE input images:
  assets-raw/elf-front.jpg   full-body front   -> identity / proportions
  assets-raw/elf-face.jpg    face close-up     -> face, hair, hat brim
  assets-raw/elf-back.jpg    full-body back    -> back of hat, outfit from behind

The three photos show the family's red felt toy elf lying on its side on a sofa (head pointing
LEFT). They are rotated 90 degrees clockwise to stand upright before upload. The photos supply the
face, the hat silhouette and the body shape only. The outfit, colours and art style come from
references/elf-character-sheet.md, and the prompt below says so explicitly.

Output: portrait 1024x1536 RGB PNG. Front view LEFT, back view RIGHT, face close-up top centre,
plain very light neutral background, no text of any kind.
"""
import base64, io, json, os, sys, time, uuid, urllib.request, urllib.error

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAWDIR = os.path.join(ROOT, 'assets-raw')
CACHE = os.path.join(ROOT, 'scripts', '_elfie_raw')
OUT = os.path.join(RAWDIR, 'elfie-sheet.png')
MODEL = 'gpt-image-2.6-sunburst'
SIZE = '1024x1536'
OUT_W, OUT_H = 1024, 1536
INPUTS = ['elf-front.jpg', 'elf-face.jpg', 'elf-back.jpg']  # order matters: referenced in prompt

PROMPT = (
    "Create ONE clean character reference sheet of a single original cartoon character, Elfie the "
    "Elf, a cheerful little boy elf who is Santa's helper. "
    "INPUT IMAGES: image 1 is a full-body front view, image 2 is a close-up of the face, image 3 is "
    "a full-body back view. They are photos of a felt toy and are used ONLY for the face shape, "
    "the head-and-hat silhouette and the overall body shape. Do NOT copy the toy's red felt suit, "
    "white collar, the sofa fabric, the shadows or the photo lighting. Redesign the outfit and "
    "colours exactly as described below. "
    "ART STYLE: chibi cartoon in a children's storybook style, flat vector-like colour fills with "
    "soft-edged simple shading and a clean dark outline. Not photoreal, not a toy photo, not "
    "plastic 3D, not painterly, not detailed anime. "
    "CHARACTER CANON (identical in every view): child-like chibi proportions, head about one third "
    "of total body height not counting the hat, short arms and legs, compact rounded body. Fair, "
    "light peachy skin (#F6D2B8). Warm brown short-to-medium hair (#8A5A35) framing the face under "
    "the hat. Prominent pointed elf ears sticking out SIDEWAYS. Simple dark dot eyes, a small happy "
    "smile, light rosy cheeks (#F2A0A0). A mid-bright leaf-green tunic (#3FA34D) to mid-thigh. A "
    "dark brown leather belt (#4A2E1C) with a pale gold buckle (#E9D9A6). Red-and-white "
    "candy-cane STRIPED tights (red #D62F2F and white), with clear horizontal stripes on both legs. "
    "Green mid-calf elf boots with curled-up toes. A tall pointed green hat with a drooping tip, a "
    "red trim band around the brim and a round red pom-pom on the tip. No props, nothing in his "
    "hands. "
    "LAYOUT, portrait page: at the TOP CENTRE, a large head-and-shoulders close-up of his face "
    "looking straight at the viewer, showing the hat brim, hair, both sideways ears and the smile. "
    "Below it, side by side and the same size: on the LEFT a full-body FRONT view of Elfie standing "
    "upright, facing the viewer, arms relaxed at his sides, feet slightly apart; on the RIGHT a "
    "full-body BACK view of Elfie standing upright with his back to the viewer, showing the back of "
    "the hat, the drooping tip and pom-pom, the back of the tunic and belt, the striped tights and "
    "the heels of the boots. Both full-body figures stand on the same baseline at the same height "
    "and scale, from hat pom-pom to boot soles fully visible and uncropped. Generous even margins "
    "around all three views and clear empty space between them; nothing touches the edges. "
    "BACKGROUND: one plain, flat, very light neutral off-white (#F7F5F2) from edge to edge, with "
    "only a faint soft contact shadow under each standing figure. No room, no scenery, no props, no "
    "panels, no boxes, no frames, no dividing lines, no colour swatches. "
    "CONSISTENCY: it is the SAME character three times. Same face, same hair colour, same ear "
    "shape, same hat shape and colour, same red trim and pom-pom, same green tunic, same belt and "
    "buckle, same candy-cane stripe width and colours, same boots, same line weight and same "
    "colour palette in all three views. "
    "ABSOLUTELY NO TEXT: no words, no labels, no names, no letters, no numbers, no captions, no "
    "arrows, no logos, no signature and no watermark anywhere on the image."
)


def upright_png(path):
    """Rotate the sideways toy photo upright (head was pointing left) and encode as PNG bytes."""
    im = Image.open(path).convert('RGB').rotate(-90, expand=True)
    s = 1024 / max(im.size)
    if s < 1:
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'PNG')
    return buf.getvalue()


def multipart(fields, files):
    """Build a multipart/form-data body. files = [(field, filename, bytes, mime)]."""
    boundary = uuid.uuid4().hex
    out = io.BytesIO()
    for k, v in fields.items():
        out.write(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n'.encode())
        out.write(str(v).encode() + b'\r\n')
    for field, fname, data, mime in files:
        out.write(f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; '
                  f'filename="{fname}"\r\nContent-Type: {mime}\r\n\r\n'.encode())
        out.write(data + b'\r\n')
    out.write(f'--{boundary}--\r\n'.encode())
    return out.getvalue(), 'multipart/form-data; boundary=' + boundary


def api_edit(name):
    raw = os.path.join(CACHE, name + '.png')
    if os.path.exists(raw):
        print(f'raw  {name} (cached)', flush=True)
        return raw
    key = os.environ.get('OPENAI_API_KEY')
    if not key:
        sys.exit('OPENAI_API_KEY is not set')
    for f in INPUTS:
        if not os.path.exists(os.path.join(RAWDIR, f)):
            sys.exit(f'missing input image: assets-raw/{f}')
    files = [('image[]', f.replace('.jpg', '.png'), upright_png(os.path.join(RAWDIR, f)), 'image/png')
             for f in INPUTS]
    body, ctype = multipart({'model': MODEL, 'prompt': PROMPT, 'size': SIZE, 'n': 1}, files)
    req = urllib.request.Request('https://api.openai.com/v1/images/edits', data=body,
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': ctype})
    for attempt in range(3):
        t = time.time()
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                d = json.load(r)
            with open(raw, 'wb') as f:
                f.write(base64.b64decode(d['data'][0]['b64_json']))
            print(f'edit {name} {SIZE} {time.time()-t:.0f}s', flush=True)
            return raw
        except urllib.error.HTTPError as e:
            print(f'ERR  {name} HTTP {e.code} {e.read()[:300]!r}', flush=True)
            if e.code == 400:
                return None
        except Exception as e:  # network hiccup: retry
            print(f'ERR  {name} {type(e).__name__} {e}', flush=True)
        time.sleep(5 * (attempt + 1))
    return None


def finish(raw):
    """Flatten to RGB on the sheet's off-white and force exact 1024x1536 portrait."""
    im = Image.open(raw)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGB', im.size, (247, 245, 242))
        bg.paste(im, mask=im.getchannel('A'))
        im = bg
    else:
        im = im.convert('RGB')
    if im.size != (OUT_W, OUT_H):
        s = min(OUT_W / im.width, OUT_H / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        canvas = Image.new('RGB', (OUT_W, OUT_H), (247, 245, 242))
        canvas.paste(im, ((OUT_W - im.width) // 2, (OUT_H - im.height) // 2))
        im = canvas
    im.save(OUT, optimize=True)
    return im


def main():
    os.makedirs(CACHE, exist_ok=True)
    args = set(sys.argv[1:])
    if args - {'--force'}:
        sys.exit('usage: make_elfie_sheet.py [--force]')
    name = 'elfie-sheet'
    if '--force' in args:
        for p in (OUT, os.path.join(CACHE, name + '.png')):
            if os.path.exists(p):
                os.remove(p)
    elif os.path.exists(OUT):
        print(f'skip {name} (exists)')
        im = Image.open(OUT)
        print(json.dumps({name: {'file': 'assets-raw/elfie-sheet.png', 'width': im.width,
                                 'height': im.height, 'mode': im.mode}}, indent=1))
        return
    raw = api_edit(name)
    if not raw:
        print('FAIL ' + name, flush=True)
        sys.exit(1)
    im = finish(raw)
    print('ok   ' + name, flush=True)
    print(json.dumps({name: {'file': 'assets-raw/elfie-sheet.png', 'width': im.width,
                             'height': im.height, 'mode': im.mode}}, indent=1))


if __name__ == '__main__':
    main()
