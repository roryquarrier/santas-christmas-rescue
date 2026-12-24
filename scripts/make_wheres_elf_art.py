#!/usr/bin/env python3
"""Generate the "Where's Elf?" puzzle scene into public/assets/img/.

Run:  python3 scripts/make_wheres_elf_art.py [--force]
Needs OPENAI_API_KEY in the environment. Resume-safe: the finished PNG is skipped if it
already exists, and the raw API output is cached in scripts/_wheres_elf_raw/<name>.png.
--force drops both and regenerates from scratch.

Piece
  wheres-elf-scene.png   1536x1024 landscape crowd scene with Tinsel hidden mid-crowd

Tinsel is drawn from references/elf-character-sheet.md (the sheet wins over this prompt).
His red-and-white candy-cane tights + red pom-pom are the only thing that sets him apart from
the decoy elves, so the prompt forbids stripes on every other elf.

It is a full scene, so no chroma key: the output stays RGB. After generating, the answer key
(TINSEL_TARGET / TINSEL_TAP_RADIUS in src/components/WheresElf.tsx) must be set from a
vision check of the real image: the model will not reliably put Tinsel where it is asked to.
The final size is merged into public/assets/img/board/manifest.json under 'wheres-elf-scene'.
"""
import base64, json, os, sys, time, urllib.request, urllib.error

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IMG = os.path.join(ROOT, 'public', 'assets', 'img')
MANIFEST = os.path.join(IMG, 'board', 'manifest.json')
RAW = os.path.join(ROOT, 'scripts', '_wheres_elf_raw')
MODEL = 'gpt-image-2.6-sunburst'
NAME = 'wheres-elf-scene'
SIZE = '1536x1024'
OUT_SIZE = (1536, 1024)

STYLE = ("Warm children's storybook illustration, soft gouache texture, clean bold rounded shapes, "
         "a confident dark ink outline, chibi cartoon characters with flat vector-like shading and soft "
         "edges, palette: holly red #e63946, pine green #2a9d3f, tinsel gold #ffd166, snow cream #fbf3e4, "
         "soft pastel blues and pinks, with a dusky navy #0b1d3a sky glimpsed at the very top. Friendly, cosy, cute. "
         "Not photoreal, not 3D, not detailed anime, not painterly. "
         "No text, no letters, no numbers, no signs with writing, no watermark, no signature, no border, no frame. ")

PROMPT = (
    "A seek-and-find puzzle picture for young children: a very crowded, joyful Christmas fair in a snowy "
    "village square, seen from slightly above so the crowd fills almost the whole image, edge to edge. "
    "Gentle snowfall. Strings of warm fairy lights, a small decorated Christmas tree, a little carousel, "
    "striped market stalls with gingerbread and hot cocoa, presents and sledges scattered about. "
    "The square is PACKED with roughly sixty characters, all the SAME small size (each about one tenth "
    "of the image height), overlapping in friendly rows so it is dense but every character still reads "
    "clearly: snowmen with scarves, gingerbread people, nutcracker toy soldiers in red and blue, "
    "reindeer, penguins in woolly hats, children in colourful winter coats and bobble hats, Santa's "
    "helpers carrying parcels, and LOTS of Christmas elves. "
    "There are at least fifteen decoy elves scattered all over the crowd. Every decoy elf wears a green "
    "pointed hat and a green or red tunic, but their legs are ONE plain solid colour (plain green, plain "
    "red or plain white tights, never striped) and their hats have NO red pom-pom (a gold bell, a white "
    "tip or nothing). No decoy elf has striped legs. No other character in the picture wears "
    "red-and-white stripes on their legs. "
    "Hidden in the crowd is ONE special elf, Tinsel: a chibi boy elf with a big round head about one "
    "third of his height, fair peachy skin, short warm brown hair, prominent pointed ears sticking out "
    "SIDEWAYS, dark dot eyes, a small smile and rosy cheeks, a mid-bright leaf-green tunic to mid-thigh "
    "with a dark brown belt and a pale gold buckle, RED-AND-WHITE CANDY-CANE STRIPED TIGHTS, green "
    "mid-calf boots with curled toes, and a tall pointed green hat with a drooping tip, red trim and a "
    "round RED POM-POM. Tinsel is exactly the same size as everyone else, NOT tiny, standing a little "
    "right of centre and a little above the middle of the picture, in the middle of the crowd, well away "
    "from every edge and corner. He is partly hidden, peeking out between two taller characters (a "
    "snowman and a reindeer) so only his face, his hat with the red pom-pom, and his candy-cane striped "
    "legs show; his striped legs must be clearly visible. He is the only character with candy-cane "
    "striped legs. "
    + STYLE
)


def api_generate():
    raw = os.path.join(RAW, NAME + '.png')
    if os.path.exists(raw):
        print(f'raw  {NAME} (cached)', flush=True)
        return raw
    key = os.environ.get('OPENAI_API_KEY')
    if not key:
        sys.exit('OPENAI_API_KEY is not set')
    body = json.dumps({'model': MODEL, 'prompt': PROMPT, 'size': SIZE, 'n': 1}).encode()
    req = urllib.request.Request('https://api.openai.com/v1/images/generations', data=body,
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    for attempt in range(3):
        t = time.time()
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                d = json.load(r)
            with open(raw, 'wb') as f:
                f.write(base64.b64decode(d['data'][0]['b64_json']))
            print(f'gen  {NAME} {SIZE} {time.time()-t:.0f}s', flush=True)
            return raw
        except urllib.error.HTTPError as e:
            print(f'ERR  {NAME} HTTP {e.code} {e.read()[:300]!r}', flush=True)
            if e.code == 400:
                return None
        except Exception as e:  # network hiccup: retry
            print(f'ERR  {NAME} {type(e).__name__} {e}', flush=True)
        time.sleep(5 * (attempt + 1))
    return None


def make_scene():
    raw = api_generate()
    if not raw:
        return False
    im = Image.open(raw).convert('RGB')
    if im.size != OUT_SIZE:
        # cover-fit: scale to fill, centre-crop to exactly 3:2
        s = max(OUT_SIZE[0] / im.width, OUT_SIZE[1] / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        l = (im.width - OUT_SIZE[0]) // 2
        t = (im.height - OUT_SIZE[1]) // 2
        im = im.crop((l, t, l + OUT_SIZE[0], t + OUT_SIZE[1]))
    im.save(os.path.join(IMG, NAME + '.png'), optimize=True)
    return True


def update_manifest():
    path = os.path.join(IMG, NAME + '.png')
    if not os.path.exists(path):
        return None
    with open(MANIFEST) as fh:
        man = json.load(fh)
    im = Image.open(path)
    w, h = im.size
    man[NAME] = {
        'file': '../' + NAME + '.png',
        'width': w, 'height': h, 'aspect': round(w / h, 4), 'mode': im.mode,
    }
    with open(MANIFEST, 'w') as fh:
        json.dump(man, fh, indent=2)
        fh.write('\n')
    return man[NAME]


def main():
    os.makedirs(RAW, exist_ok=True)
    args = sys.argv[1:]
    if args and args != ['--force']:
        sys.exit('usage: make_wheres_elf_art.py [--force]')
    dest = os.path.join(IMG, NAME + '.png')
    if args:
        for p in (dest, os.path.join(RAW, NAME + '.png')):
            if os.path.exists(p):
                os.remove(p)
    if os.path.exists(dest):
        print(f'skip {NAME} (exists)')
    else:
        ok = make_scene()
        print(('ok   ' if ok else 'FAIL ') + NAME, flush=True)
    entry = update_manifest()
    if entry:
        print(f"final {NAME}.png: {entry['width']}x{entry['height']} aspect={entry['aspect']} mode={entry['mode']}")
    print(json.dumps({NAME: entry}, indent=1))


if __name__ == '__main__':
    main()
