#!/usr/bin/env python3
"""Generate all Santa's Christmas Rescue illustrations with GPT Image.
Run:  set -a; source ~/.hermes/.env; set +a; python3 scripts/make_images.py [name]
Resumable: skips PNGs already on disk. Pass one name to regenerate it."""
import base64, json, os, sys, time, urllib.request, urllib.error

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'img')
os.makedirs(OUT, exist_ok=True)
KEY = os.environ['OPENAI_API_KEY']
MODEL = 'gpt-image-2.6-sunburst'

# Shared style: warm storybook illustration, matching the site's navy/red/green/gold/cream palette.
STYLE = ("Warm children's storybook illustration, soft gouache texture, clean shapes, "
         "night-sky navy #0b1d3a, holly red #e63946, pine green #2a9d3f, tinsel gold #ffd166, "
         "snow cream #fbf3e4. Friendly, not scary. No watermark, no signature, no border. ")

SQUARE = ("1536x1024",)  # gpt-image-2 only accepts 1024x1024, 1536x1024, 1024x1536, auto

SPECS = {
  # name: (size, prompt)
  'hero-north-pole': ('1536x1024',
    "Wide hero scene of Santa's village at the North Pole on Christmas Eve, seen from above: a snowy "
    "village with glowing golden windows, a tall candy-cane-striped signal tower flashing a red "
    "warning light, reindeer tethered near a stable, the aurora borealis in green and gold overhead, "
    "a winding path leading to a small house in the distance. Calm but with a hint of trouble "
    "(the red light). No text. " + STYLE),
  'tinsel-elf': ('1024x1536',
    "Full-body character portrait of Tinsel, a friendly young Christmas elf girl, standing, waving "
    "hello with a worried-but-brave smile. Red pointed hat with a gold bell, green tunic with a "
    "gold belt, red-and-white striped leggings, rosy cheeks, auburn hair in two braids, big round "
    "eyes. Plain cream #fbf3e4 background. Portrait orientation. No text. " + STYLE),
  'santa-phone': ('1536x1024',
    "Father Christmas sitting in a big red armchair by a fireplace, holding an old-fashioned red "
    "telephone handset to his ear, smiling warmly and laughing, glasses on his nose, list of names "
    "on his knee. Christmas tree behind him. Landscape orientation. No text. " + STYLE),
  'envelope': ('1536x1024',
    "A big cream envelope sealed with a red wax stamp shaped like a Christmas tree, a sprig of holly "
    "laid across it, a gold ribbon, sitting on a wooden table with a few letters underneath. "
    "Landscape orientation, centered, generous margins. No text on the envelope, no writing. " + STYLE),
  'magnifier': ('1536x1024',
    "A large wooden toy magnifying glass with a gold rim lying on a snowy windowsill, through its "
    "lens we see a tiny green elf hat peeking out from behind a snowdrift. Landscape orientation. "
    "No text. " + STYLE),
  'star-badge': ('1024x1024',
    "A single chunky gold five-pointed star badge with a small red ribbon at the bottom, flat "
    "storybook style, thick dark outline, centered on a plain cream #fbf3e4 background. Square. "
    "No text. " + STYLE),
  'token-elf': ('1024x1024',
    "A round game token for a board game: a flat illustrated elf face (red hat with gold bell, green "
    "hood, rosy cheeks, big eyes) inside a solid red circle with a thick white ring, centered. "
    "Flat, bold, readable at 40 pixels. Plain cream #fbf3e4 background, nothing else. Square. No text. " + STYLE),
  'token-bear': ('1024x1024',
    "A round game token for a board game: a flat illustrated friendly brown teddy bear face (round "
    "ears, small nose, smile) inside a solid blue circle with a thick white ring, centered. Flat, "
    "bold, readable at 40 pixels. Plain cream #fbf3e4 background, nothing else. Square. No text. " + STYLE),
  'board-bg': ('1024x1024',
    "A square children's Snakes and Ladders game board with a Christmas theme, seen flat from above. "
    "Exactly 100 squares in a 10 by 10 grid, numbered 1 to 100 in a serpentine order: the bottom row "
    "runs 1 to 10 left to right, the next row up runs 11 to 20 right to left, and so on, ending with "
    "100 in the top-left corner. Every square shows its number clearly in bold dark digits in the "
    "corner. The squares alternate snow-cream #fbf3e4 and soft pine green, with a few red squares. "
    "Eight ladders drawn as gold candy-cane striped ladders, and ten snakes drawn as friendly green "
    "tinsel-snakes with red tongues. Decorations: holly, snowflakes, small presents, a snowman in "
    "one corner and a Christmas tree in another. The outer edge is a navy #0b1d3a border with gold "
    "stars. Numbers must be legible and correctly ordered. No title text. " + STYLE),
  'tracker-santa': ('1536x1024',
    "A wide storybook map for a Santa tracker: a dotted gold path winding across a snowy landscape "
    "from an igloo village at the North Pole on the far left, over mountains, a frozen sea, a pine "
    "forest, ending at a small cosy house with lit windows on the far right. Soft navy night sky, "
    "stars, a crescent moon. Flat illustrated map style. The dotted path must be clearly visible "
    "and continuous. No text, no labels. " + STYLE),
}

def gen(name, size, prompt):
    dest = os.path.join(OUT, name + '.png')
    if os.path.exists(dest):
        print(f'skip {name} (exists)'); return
    body = json.dumps({'model': MODEL, 'prompt': prompt, 'size': size, 'n': 1}).encode()
    req = urllib.request.Request('https://api.openai.com/v1/images/generations', data=body,
        headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
    for attempt in range(3):
        t = time.time()
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                d = json.load(r)
            open(dest, 'wb').write(base64.b64decode(d['data'][0]['b64_json']))
            print(f'ok   {name} {size} {time.time()-t:.0f}s {os.path.getsize(dest)//1024} KB', flush=True)
            return
        except urllib.error.HTTPError as e:
            print(f'ERR  {name} HTTP {e.code} {e.read()[:200]}', flush=True)
            if e.code in (400,): return
        except Exception as e:
            print(f'ERR  {name} {type(e).__name__} {e}', flush=True)
        time.sleep(5 * (attempt + 1))

want = sys.argv[1] if len(sys.argv) > 1 else None
for name, (size, prompt) in SPECS.items():
    if want and name != want: continue
    gen(name, size, prompt)
print('done')
