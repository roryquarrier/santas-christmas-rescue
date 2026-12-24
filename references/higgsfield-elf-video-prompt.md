# Higgsfield — Tinsel the Elf video prompt

### 1. Upload these reference images
| Slot | File | Purpose |
|---|---|---|
| Character ref 1 | `assets-raw/elf-front.jpg` | Main full-body look (outfit, proportions) |
| Character ref 2 | `assets-raw/elf-face.jpg` | Face, ears, hair, hat detail |
| Character ref 3 | `assets-raw/elf-back.jpg` | Back of the hat, ears and outfit, so he looks right when he turns |
| Background / start frame | `assets-raw/elf-background.jpg` | Painted scene, used as is |

**Settings:** 16:9 · **8–10 s** · single continuous shot · audio/lip-sync **on** (if the model offers it) · lock the seed once you get a good take.

### 2. Main prompt
```
A short, single-shot animated clip of Tinsel the Elf, matching the uploaded character reference images exactly. Chibi cartoon elf in a clean, flat, vector-like children's-storybook style with soft-edged shading. Child-like proportions: head about one third of his total height, short arms and legs, compact body. Fair, light peachy skin; warm brown short-to-medium hair framing his face; prominent pointed elf ears sticking out sideways; simple dark dot eyes, small happy smile, light rosy cheeks. He wears a mid-bright leaf-green tunic to mid-thigh, a dark brown leather belt with a light-coloured buckle, red-and-white candy-cane striped tights, green curled-toe elf boots to mid-calf, and a tall pointed green hat with a slight droop at the tip and red trim and a red pom-pom.

Setting: the uploaded hand-painted anime-style background plate, unchanged — a peaceful open scene in a muted pastel palette with soft, diffuse natural daylight. Tinsel stands in the lower centre of the frame. Soft, slow snowfall drifts through the air with tiny twinkling sparkles.

Action: Tinsel spots the camera, bounces on his toes and waves excitedly with one hand, hat tip wobbling. Then he looks straight into the lens and speaks warmly to the viewer, with natural lip-sync and lively, friendly gestures — hands to his cheeks on "Oh no!", then opening his hands towards the camera when he says the children's names.

Dialogue (Tinsel, bright youthful voice, gentle British accent, cheerful and clear):
"Hello! I'm Tinsel the Elf! Oh no — Santa's sleigh has broken down! Clemmie and Teddy, I need your help to save Christmas!"

Camera: begins as a mid-shot (head to knees) and makes a gentle, slow push-in towards a medium close-up across the whole clip. Slight, warm handheld drift. One continuous take, no cuts.

Mood: warm, bright, playful and magical, made for young children. Character design, colours and art style stay identical to the reference images in every frame.
```

### 3. Negative prompt / avoid
```
extra characters, other people, Santa on screen, animals, duplicate elf, text, subtitles, captions, logos, watermarks, title cards, morphing limbs, extra fingers, warped hands, melting face, changing outfit colours, solid-colour tights, missing ears, small ears, realistic human proportions, adult body, photorealistic, 3D render, plastic CGI look, detailed anime eyes, style drift away from the reference images, background changes, scene cuts, fast zoom, shaky camera, flicker, dark or gloomy lighting, scary expressions
```

### 4. Timing guide (≈ 10 s)
| Time | Beat | Camera |
|---|---|---|
| 0.0–1.5 s | Tinsel notices the camera, bounces, waves excitedly | Mid-shot, push-in starts |
| 1.5–3.5 s | "Hello! I'm Tinsel the Elf!" | Slow push-in continues |
| 3.5–6.0 s | "Oh no — Santa's sleigh has broken down!" (hands to cheeks) | Slow push-in |
| 6.0–9.5 s | "Clemmie and Teddy, I need your help to save Christmas!" (open hands to camera) | Ends at medium close-up |
| 9.5–10 s | Hopeful smile, holds the look | Settle |

The script is **22 words** (about 8 s of speech).

**If the model is limited to 5–6 s,** use this shorter 14-word line and leave out the opening wave:
> "Hi, I'm Tinsel the Elf! Santa's sleigh is broken — Clemmie and Teddy, please help!"

### 5. Pronunciation and spelling check
- **Clemmie** is spelt C-L-E-M-M-I-E and said "CLEM-ee". Never "Clemmy".
- **Teddy** is said "TED-ee".
- If the voice says "Clemmie" wrong, put the sound-it-out spelling ("Clem-ee and Teddy") **only** in the voice field, never in captions or on-screen text.

### 6. Before you keep a take
- [ ] Passes the 8-point identity checklist in `elf-character-sheet.md` §4
- [ ] Candy-cane tights, red pom-pom and sideways ears visible
- [ ] Background matches the plate; no text or watermark
- [ ] Single shot, smooth push-in, no cuts
- [ ] Both names spoken clearly and correctly
